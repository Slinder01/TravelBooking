"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";

type Comment = {
  _id: string;
  content: string;
  createdAt: string;
  author: { _id: string; name: string } | null;
};

type Discussion = {
  likeCount: number;
  likedByMe: boolean;
  comments: Comment[];
};

const button =
  "rounded-full border border-[var(--rule)] px-5 py-2 font-semibold " +
  "hover:bg-[var(--panel-gray)] disabled:opacity-50";

const field =
  "block w-full border border-[var(--rule)] rounded-br-[25px] p-4";

async function readDiscussion(postId: string, signal?: AbortSignal) {
  const response = await fetch(`/api/posts/${postId}`, {
    credentials: "include",
    cache: "no-store",
    signal,
  });

  if (!response.ok) throw new Error("Could not load the discussion.");

  const data: Discussion = await response.json();
  if (!Array.isArray(data.comments)) {
    throw new Error("The story API is missing the comments field. Check Step 12.1.");
  }
  return data;
}

export default function StoryInteractions({ postId }: { postId: string }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <p>Loading discussion…</p>;

  return (
    <DiscussionPanel
      key={`${postId}-${user?.id ?? "guest"}`}
      postId={postId}
      userId={user?.id}
    />
  );
}

function DiscussionPanel({ postId, userId }: { postId: string; userId?: string }) {
  const [discussion, setDiscussion] = useState<Discussion | null>(null);
  const [draft, setDraft] = useState("");
  const [editId, setEditId] = useState("");
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    readDiscussion(postId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setDiscussion(result);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message);
      });

    return () => controller.abort();
  }, [postId, reload]);

  async function change(
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    content?: string
  ) {
    if (busy) return;
    setError("");

    if (content !== undefined && !content.trim()) {
      setError("Enter a comment first.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/${path}`, {
        method,
        credentials: "include",
        headers: content === undefined
          ? undefined
          : { "Content-Type": "application/json" },
        body: content === undefined
          ? undefined
          : JSON.stringify({ content: content.trim() }),
      });

      if (!response.ok) {
        const details = await response.json().catch(() => null);
        const message = details?.message;
        throw new Error(
          Array.isArray(message) ? message.join(" ") : message || "Could not save the change."
        );
      }

      if (content !== undefined && method === "POST") setDraft("");
      if (method === "PATCH" || path === `comments/${editId}`) setEditId("");

      // Read the saved state, including counts and comment authors.
      setDiscussion(null);
      setReload((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 border-t border-[var(--rule)] pt-8">
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}

      {!discussion ? (
        error ? (
          <button className={button} onClick={() => {
            setError("");
            setReload((value) => value + 1);
          }}>Reload discussion</button>
        ) : <p>Loading discussion…</p>
      ) : (
        <>
          <div className="flex items-center gap-4">
            {userId && (
              <button
                type="button"
                className={button}
                disabled={busy}
                aria-pressed={discussion.likedByMe}
                onClick={() => change(
                  `posts/${postId}/like`,
                  discussion.likedByMe ? "DELETE" : "POST"
                )}
              >
                {discussion.likedByMe ? "Unlike" : "Like"}
              </button>
            )}
            <span>{discussion.likeCount} {discussion.likeCount === 1 ? "like" : "likes"}</span>
          </div>

          <h2 className="mt-10 mb-5 text-2xl font-bold">
            Comments ({discussion.comments.length})
          </h2>

          {userId ? (
            <form onSubmit={(event) => {
              event.preventDefault();
              void change(`posts/${postId}/comments`, "POST", draft);
            }}>
              <label htmlFor="new-comment" className="mb-2 block font-semibold">
                Add a comment
              </label>
              <textarea
                id="new-comment" className={field} rows={3} maxLength={500}
                value={draft} disabled={busy}
                onChange={(event) => setDraft(event.target.value)}
              />
              <div className="mt-2 flex items-center justify-between">
                <small>{draft.length}/500</small>
                <button className={button} disabled={busy || !draft.trim()}>
                  Post Comment
                </button>
              </div>
            </form>
          ) : (
            <Link href="/login" className="underline">Sign in to like or comment</Link>
          )}

          {discussion.comments.length === 0 && (
            <p className="mt-6">No comments yet.</p>
          )}

          {discussion.comments.map((comment) => (
            <article key={comment._id} className="mt-6 border-t border-[var(--rule)] pt-5">
              <p className="font-semibold">{comment.author?.name || "Traveler"}</p>

              {editId === comment._id ? (
                <form className="mt-3" onSubmit={(event) => {
                  event.preventDefault();
                  void change(`comments/${comment._id}`, "PATCH", editText);
                }}>
                  <textarea
                    aria-label="Edit comment" className={field} rows={3}
                    value={editText} maxLength={500} disabled={busy}
                    onChange={(event) => setEditText(event.target.value)}
                  />
                  <div className="mt-2 flex gap-3">
                    <button className={button} disabled={busy || !editText.trim()}>Save</button>
                    <button type="button" className={button} disabled={busy}
                      onClick={() => setEditId("")}>Cancel</button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="mt-2 whitespace-pre-wrap break-words">{comment.content}</p>
                  {userId && userId === comment.author?._id && (
                    <div className="mt-3 flex gap-4 text-sm">
                      <button disabled={busy} className="underline" onClick={() => {
                        setEditId(comment._id);
                        setEditText(comment.content);
                      }}>Edit</button>
                      <button disabled={busy} className="text-red-700 underline" onClick={() => {
                        if (window.confirm("Delete this comment?")) {
                          void change(`comments/${comment._id}`, "DELETE");
                        }
                      }}>Delete</button>
                    </div>
                  )}
                </>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}