"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { fetchWithSession } from "@/lib/session-refresh";
import {
  DiscussionCommentItem,
  DiscussionComposer,
  DiscussionData,
  DiscussionEngagementBar,
} from "./DiscussionParts";

async function readDiscussion(postId: string, signal?: AbortSignal) {
  const response = await fetchWithSession(`/api/posts/${postId}`, {
    cache: "no-store",
    signal,
  });

  if (!response.ok) throw new Error("Could not load the discussion.");

  const data: DiscussionData = await response.json();
  if (!Array.isArray(data.comments)) {
    throw new Error("Comments are temporarily unavailable. Please try again.");
  }
  return data;
}

async function sendDiscussionMutation(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  content?: string
): Promise<{ likeCount?: number } | null> {
  const response = await fetchWithSession(`/api/${path}`, {
    method,
    headers:
      content === undefined ? undefined : { "Content-Type": "application/json" },
    body:
      content === undefined ? undefined : JSON.stringify({ content: content.trim() }),
  });

  const details = await response.json().catch(() => null);

  if (!response.ok) {
    const message = details?.message;
    const err = new Error(
      Array.isArray(message)
        ? message.join(" ")
        : message || "Could not save your change."
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  return details;
}

export default function StoryInteractions({ postId }: { postId: string }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="mt-10 border-t border-[var(--rule)] pt-8 space-y-4 animate-pulse">
        <div className="h-10 w-44 bg-[var(--panel-gray)] rounded-full" />
        <div className="h-24 bg-[var(--panel-gray)]" />
      </div>
    );
  }

  return (
    <DiscussionPanel
      key={`${postId}-${user?.id ?? "guest"}`}
      postId={postId}
      userId={user?.id}
    />
  );
}

function DiscussionLoadingState({
  error,
  onReload,
}: {
  error: string;
  onReload: () => void;
}) {
  if (error) {
    return (
      <button
        type="button"
        className="h-10 px-5 rounded-full border border-[var(--ink)] text-xs font-bold text-[var(--ink)] cursor-pointer"
        onClick={onReload}
      >
        Reload discussion
      </button>
    );
  }
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-10 w-44 bg-[var(--panel-gray)] rounded-full" />
      <div className="h-24 bg-[var(--panel-gray)]" />
    </div>
  );
}

function DiscussionPanel({ postId, userId }: { postId: string; userId?: string }) {
  const [discussion, setDiscussion] = useState<DiscussionData | null>(null);
  const [draft, setDraft] = useState("");
  const [editId, setEditId] = useState("");
  const [editText, setEditText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [busy, setBusy] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    readDiscussion(postId, controller.signal)
      .then((result) => {
        if (active && !controller.signal.aborted) setDiscussion(result);
      })
      .catch((err: Error) => {
        if (active && !controller.signal.aborted) setError(err.message);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [postId, reload]);

  async function toggleLike() {
    if (!discussion || likeBusy) return;
    setError("");
    const wasLiked = discussion.likedByMe;
    const prevCount = discussion.likeCount;
    const nextLiked = !wasLiked;

    // Instant optimistic toggle for tactile spring feedback
    setDiscussion((prev) =>
      prev
        ? {
            ...prev,
            likedByMe: nextLiked,
            likeCount: Math.max(0, prev.likeCount + (nextLiked ? 1 : -1)),
          }
        : prev
    );

    setLikeBusy(true);
    try {
      const result = await sendDiscussionMutation(
        `posts/${postId}/like`,
        wasLiked ? "DELETE" : "POST"
      );
      if (typeof result?.likeCount === "number") {
        setDiscussion((prev) =>
          prev
            ? { ...prev, likedByMe: nextLiked, likeCount: result.likeCount! }
            : prev
        );
      }
    } catch (err) {
      const status = (err as Error & { status?: number })?.status;
      if (status === 409 && nextLiked) {
        // Already liked on server (e.g. another tab) — reconcile smoothly to liked state
        setDiscussion((prev) =>
          prev ? { ...prev, likedByMe: true, likeCount: Math.max(1, prevCount) } : prev
        );
        setReload((value) => value + 1);
      } else if (status === 404 && !nextLiked) {
        // Already unliked on server — reconcile smoothly to unliked state
        setDiscussion((prev) =>
          prev ? { ...prev, likedByMe: false, likeCount: Math.max(0, prevCount) } : prev
        );
        setReload((value) => value + 1);
      } else {
        setDiscussion((prev) =>
          prev ? { ...prev, likedByMe: wasLiked, likeCount: prevCount } : prev
        );
        const msg = err instanceof Error ? err.message : "Could not update like.";
        setError(msg);
        toast.error(msg, { id: "story-like-status" });
      }
    } finally {
      setLikeBusy(false);
    }
  }

  async function mutate(
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    content?: string,
    successToast?: string
  ) {
    if (busy) return;
    setError("");

    if (content !== undefined && !content.trim()) {
      setError("Enter a comment first.");
      return;
    }

    setBusy(true);
    try {
      await sendDiscussionMutation(path, method, content);
      if (content !== undefined && method === "POST") setDraft("");
      if (method === "PATCH") setEditId("");
      setConfirmDeleteId("");
      if (successToast) toast.success(successToast);
      setReload((value) => value + 1);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 border-t border-[var(--rule)] pt-8 space-y-8">
      {error && (
        <p
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
        >
          {error}
        </p>
      )}

      {!discussion ? (
        <DiscussionLoadingState
          error={error}
          onReload={() => {
            setError("");
            setReload((value) => value + 1);
          }}
        />
      ) : (
        <>
          <DiscussionEngagementBar
            postId={postId}
            userId={userId}
            busy={likeBusy}
            likedByMe={discussion.likedByMe}
            likeCount={discussion.likeCount}
            commentCount={discussion.comments.length}
            onToggleLike={() => void toggleLike()}
          />

          <DiscussionComposer
            postId={postId}
            userId={userId}
            draft={draft}
            busy={busy}
            onDraftChange={setDraft}
            onSubmit={() =>
              void mutate(`posts/${postId}/comments`, "POST", draft, "Comment posted.")
            }
          />

          {discussion.comments.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              No comments yet. Start the discussion above.
            </p>
          ) : (
            <div className="divide-y divide-[var(--rule)] border-t border-[var(--rule)]">
              {discussion.comments.map((comment) => (
                <DiscussionCommentItem
                  key={comment._id}
                  comment={comment}
                  userId={userId}
                  isEditing={editId === comment._id}
                  editText={editText}
                  confirmDeleteId={confirmDeleteId}
                  busy={busy}
                  onEditTextChange={setEditText}
                  onSaveEdit={() =>
                    void mutate(
                      `comments/${comment._id}`,
                      "PATCH",
                      editText,
                      "Comment updated."
                    )
                  }
                  onCancelEdit={() => setEditId("")}
                  onStartEdit={() => {
                    setEditId(comment._id);
                    setEditText(comment.content);
                    setConfirmDeleteId("");
                  }}
                  onRequestDelete={() => setConfirmDeleteId(comment._id)}
                  onCancelDelete={() => setConfirmDeleteId("")}
                  onConfirmDelete={() =>
                    void mutate(
                      `comments/${comment._id}`,
                      "DELETE",
                      undefined,
                      "Comment deleted."
                    )
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
