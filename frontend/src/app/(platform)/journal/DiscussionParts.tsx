"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, m, useAnimate } from "motion/react";
import { ContentActions } from "@/components/content-actions";
import { ChatIcon, HeartIcon, HeartOutlineIcon, RestartIcon } from "@/components/ui/icons";
import {
  CopyButton,
  KINETIC_EASE,
  KINETIC_TAP_SPRING,
  KineticBurst,
  RollingCount,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import { cn } from "@/lib/utils";

export type DiscussionComment = {
  _id: string;
  content: string;
  createdAt: string;
  author: { _id: string; name: string } | null;
};

export type DiscussionData = {
  likeCount: number;
  likedByMe: boolean;
  comments: DiscussionComment[];
};

const COMMENT_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatAuthorInitials(name?: string): string {
  const s = (name || "T").trim();
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return s.slice(0, 2).toUpperCase();
}

function LikeToggleButton({
  busy,
  likedByMe,
  likeCount,
  onToggleLike,
}: {
  busy: boolean;
  likedByMe: boolean;
  likeCount: number;
  onToggleLike: () => void;
}) {
  const [burstId, setBurstId] = useState(0);
  const [heartScope, animateHeart] = useAnimate<HTMLSpanElement>();

  function handleClick() {
    if (busy) return;
    const willLike = !likedByMe;
    if (willLike) {
      setBurstId((id) => id + 1);
      if (heartScope.current) {
        void animateHeart(
          heartScope.current,
          {
            scale: [0.7, 1.44, 0.88, 1.12, 1],
            rotate: [0, -16, 9, -3, 0],
            y: [0, -3.5, 0.5, -1, 0],
          },
          { duration: 0.44, times: [0, 0.32, 0.58, 0.8, 1], ease: KINETIC_EASE }
        );
      }
    } else if (heartScope.current) {
      void animateHeart(
        heartScope.current,
        { scale: [0.84, 1], rotate: 0, y: [1.5, 0] },
        { duration: 0.15, ease: KINETIC_EASE }
      );
    }
    onToggleLike();
  }

  return (
    <m.button
      type="button"
      aria-pressed={likedByMe}
      aria-busy={busy}
      onClick={handleClick}
      whileTap={{ scale: 0.94 }}
      transition={KINETIC_TAP_SPRING}
      className={cn(
        "relative overflow-visible h-11 min-w-[122px] justify-center px-5 rounded-full border text-sm font-semibold inline-flex items-center gap-2 transition-[color,background-color,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] cursor-pointer select-none tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2",
        likedByMe
          ? "bg-[var(--ink)] text-white border-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--midnight)]"
          : "bg-white text-[var(--ink)] border-[var(--rule)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--ink)]"
      )}
    >
      <span className="relative inline-flex items-center justify-center w-4 h-4 overflow-visible">
        <KineticBurst burstId={burstId} variant="hearts" />
        <span
          ref={heartScope}
          className="relative z-10 inline-flex items-center justify-center will-change-transform"
        >
          {likedByMe ? (
            <HeartIcon className="w-4 h-4 text-[var(--terracotta)]" />
          ) : (
            <HeartOutlineIcon className="w-4 h-4" />
          )}
        </span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span>{likedByMe ? "Liked" : "Like"}</span>
        <span aria-hidden="true" className="opacity-50">
          ·
        </span>
        <RollingCount value={likeCount} />
      </span>
    </m.button>
  );
}

export function DiscussionEngagementBar({
  postId,
  userId,
  busy,
  likedByMe,
  likeCount,
  commentCount,
  onToggleLike,
}: {
  postId: string;
  userId?: string;
  busy: boolean;
  likedByMe: boolean;
  likeCount: number;
  commentCount: number;
  onToggleLike: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <ContentActions type="post" id={postId} />
      {userId ? (
        <LikeToggleButton
          busy={busy}
          likedByMe={likedByMe}
          likeCount={likeCount}
          onToggleLike={onToggleLike}
        />
      ) : (
        <span className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-[var(--rule)] text-sm font-semibold text-[var(--ink)] tabular-nums">
          <HeartIcon className="w-4 h-4 text-[var(--terracotta)]" />
          <span>
            {likeCount} {likeCount === 1 ? "like" : "likes"}
          </span>
        </span>
      )}

      <span className="inline-flex items-center gap-2 text-sm text-[var(--muted)] tabular-nums">
        <ChatIcon className="w-4 h-4 text-[var(--ink)]" />
        <span>
          {commentCount} {commentCount === 1 ? "comment" : "comments"}
        </span>
      </span>

      <CopyButton
        value={() =>
          typeof window !== "undefined"
            ? `${window.location.origin}/journal/${postId}`
            : `/journal/${postId}`
        }
        variant="share"
        label="Share"
        copiedLabel="Link copied"
        toastMessage="Story link copied."
        ariaLabel="Copy story link"
        className="h-11 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] bg-white text-xs font-semibold text-[var(--ink)] ml-auto"
      />
    </div>
  );
}

export function DiscussionComposer({
  postId,
  userId,
  draft,
  busy,
  onDraftChange,
  onSubmit,
}: {
  postId: string;
  userId?: string;
  draft: string;
  busy: boolean;
  onDraftChange: (next: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
        Discussion
      </h2>

      {userId ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className="space-y-3"
        >
          <label
            htmlFor="new-comment"
            className="block text-sm font-semibold text-[var(--ink)]"
          >
            Add a comment
          </label>
          <textarea
            id="new-comment"
            rows={3}
            maxLength={500}
            value={draft}
            disabled={busy}
            placeholder="Share a tip or ask the author about this route..."
            onChange={(event) => onDraftChange(event.target.value)}
            className="block w-full border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white p-4 text-sm text-[var(--ink)] rounded-none"
          />
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-[var(--muted)] tabular-nums">
              {draft.length} / 500
            </span>
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className={cn(
                "h-10 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45",
                TACTILE_BUTTON
              )}
            >
              {busy && <RestartIcon className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? "Posting…" : "Post Comment"}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)]/40 p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-[var(--muted)]">
            Sign in to like stories and join the conversation.
          </p>
          <Link
            href={`/login?returnTo=/journal/${postId}`}
            className="h-10 px-5 rounded-full bg-[var(--ink)] text-white text-xs font-bold inline-flex items-center"
          >
            Sign in
          </Link>
        </div>
      )}
    </div>
  );
}

function CommentOwnerControls({
  comment,
  busy,
  confirmDeleteId,
  onStartEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  comment: DiscussionComment;
  busy: boolean;
  confirmDeleteId: string;
  onStartEdit: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs">
      <button
        type="button"
        disabled={busy}
        className="font-semibold text-[var(--ink)] underline underline-offset-4 cursor-pointer"
        onClick={onStartEdit}
      >
        Edit
      </button>

      <AnimatePresence mode="wait" initial={false}>
        {confirmDeleteId === comment._id ? (
          <m.div
            key="confirm"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            className="inline-flex items-center gap-2"
          >
            <button
              type="button"
              disabled={busy}
              onClick={onConfirmDelete}
              className={cn(
                "h-7 px-3 rounded-full bg-[var(--status-alert)] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50",
                TACTILE_BUTTON
              )}
            >
              {busy && <RestartIcon className="w-3 h-3 animate-spin" />}
              <span>{busy ? "Deleting…" : "Confirm delete"}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onCancelDelete}
              className="text-[var(--muted)] hover:text-[var(--ink)] underline cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </m.div>
        ) : (
          <m.button
            key="delete"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            type="button"
            disabled={busy}
            className="font-semibold text-[var(--status-alert)] underline underline-offset-4 cursor-pointer disabled:opacity-45"
            onClick={onRequestDelete}
          >
            Delete
          </m.button>
        )}
      </AnimatePresence>
    </div>
  );
}

export function DiscussionCommentItem({
  comment,
  userId,
  isEditing,
  editText,
  confirmDeleteId,
  busy,
  onEditTextChange,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  comment: DiscussionComment;
  userId?: string;
  isEditing: boolean;
  editText: string;
  confirmDeleteId: string;
  busy: boolean;
  onEditTextChange: (next: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onStartEdit: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const isOwner = Boolean(userId && userId === comment.author?._id);

  return (
    <article className="py-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] text-xs font-bold text-[var(--ink)] flex items-center justify-center">
            {formatAuthorInitials(comment.author?.name)}
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--ink)]">
              {comment.author?.name || "Traveler"}
            </p>
            {comment.createdAt && (
              <time className="text-xs text-[var(--muted)]">
                {COMMENT_DATE_FORMATTER.format(new Date(comment.createdAt))}
              </time>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {isEditing ? (
          <m.form
            key="edit"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              onSaveEdit();
            }}
          >
            <textarea
              aria-label="Edit comment"
              rows={3}
              value={editText}
              maxLength={500}
              disabled={busy}
              onChange={(event) => onEditTextChange(event.target.value)}
              className="block w-full border border-[var(--ink)] bg-white p-3.5 text-sm rounded-none focus:outline-none"
            />
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={busy || !editText.trim()}
                className={cn(
                  "h-9 px-5 rounded-full bg-[var(--ink)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45",
                  TACTILE_BUTTON
                )}
              >
                {busy && <RestartIcon className="w-3.5 h-3.5 animate-spin" />}
                <span>{busy ? "Saving…" : "Save"}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onCancelEdit}
                className={cn(
                  "h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold cursor-pointer",
                  TACTILE_BUTTON
                )}
              >
                Cancel
              </button>
            </div>
          </m.form>
        ) : (
          <m.div
            key="read"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="space-y-3"
          >
            <p className="text-sm leading-relaxed text-[var(--ink)]/90 whitespace-pre-wrap break-words">
              {comment.content}
            </p>
            <ContentActions type="comment" id={comment._id} />
            {isOwner && (
              <CommentOwnerControls
                comment={comment}
                busy={busy}
                confirmDeleteId={confirmDeleteId}
                onStartEdit={onStartEdit}
                onRequestDelete={onRequestDelete}
                onCancelDelete={onCancelDelete}
                onConfirmDelete={onConfirmDelete}
              />
            )}
          </m.div>
        )}
      </AnimatePresence>
    </article>
  );
}
