"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ChatIcon, ReplyIcon, StarIcon } from "@/components/ui/icons";
import { EditorialConfirmDialog } from "@/components/ui/micro-interactions";
import type { HotelReview } from "@/types/reviews";
import { formatShortIsoDate, REVIEWS_PAGE_SIZE } from "./hotel-moderator-shared";

type ReviewFilter = "all" | "awaiting" | "replied";

const REVIEW_FILTERS: Array<readonly [ReviewFilter, string]> = [
  ["all", "All"],
  ["awaiting", "Needs Reply"],
  ["replied", "Replied"],
];

const MAX_REPLY_LENGTH = 1000;

function getGuestAuthorLabel(userId: HotelReview["userId"]): string {
  if (!userId) return "Verified Guest";
  if (typeof userId === "string") return `Guest (${userId.slice(-6)})`;
  return userId.name || userId.email || "Verified Guest";
}

export function HotelModeratorReviewsTab({
  reviews,
  busyReviewId,
  onCreateReply,
  onUpdateReply,
  onDeleteReply,
}: {
  reviews: HotelReview[];
  busyReviewId: string | null;
  onCreateReply: (reviewId: string, text: string) => Promise<boolean>;
  onUpdateReply: (reviewId: string, text: string) => Promise<boolean>;
  onDeleteReply: (reviewId: string) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [page, setPage] = useState(1);
  const [activeEditorId, setActiveEditorId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<"create" | "edit">("create");
  const [draftText, setDraftText] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const repliedCount = useMemo(
    () => reviews.filter((r) => Boolean(r.moderatorReply?.text)).length,
    [reviews]
  );

  const filteredReviews = useMemo(() => {
    if (filter === "awaiting") {
      return reviews.filter((r) => !r.moderatorReply?.text);
    }
    if (filter === "replied") {
      return reviews.filter((r) => Boolean(r.moderatorReply?.text));
    }
    return reviews;
  }, [reviews, filter]);

  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / REVIEWS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedReviews = filteredReviews.slice(
    (safePage - 1) * REVIEWS_PAGE_SIZE,
    safePage * REVIEWS_PAGE_SIZE
  );

  function openComposer(review: HotelReview, mode: "create" | "edit") {
    setActiveEditorId(review._id);
    setEditorMode(mode);
    setDraftText(mode === "edit" ? review.moderatorReply?.text ?? "" : "");
    setDraftError(null);
  }

  function closeComposer() {
    setActiveEditorId(null);
    setDraftText("");
    setDraftError(null);
  }

  async function handleSubmitReply(e: FormEvent, reviewId: string) {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) {
      setDraftError("Please enter a reply before submitting.");
      return;
    }
    if (trimmed.length > MAX_REPLY_LENGTH) {
      setDraftError(`Reply must be ${MAX_REPLY_LENGTH} characters or fewer.`);
      return;
    }
    setDraftError(null);
    const ok =
      editorMode === "edit"
        ? await onUpdateReply(reviewId, trimmed)
        : await onCreateReply(reviewId, trimmed);
    if (ok) {
      closeComposer();
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteReviewId) return;
    setDeleteError(null);
    const ok = await onDeleteReply(confirmDeleteReviewId);
    if (ok) {
      if (activeEditorId === confirmDeleteReviewId) {
        closeComposer();
      }
      setConfirmDeleteReviewId(null);
    } else {
      setDeleteError("Could not remove the reply. Please try again.");
    }
  }

  return (
    <section className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] overflow-hidden">
      <div className="p-6 border-b border-[var(--rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
            Guest Reviews & Responses
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
            {filteredReviews.length} of {reviews.length} reviews shown · {repliedCount} replied
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 border border-[var(--rule)] bg-white p-1 rounded-full">
          {REVIEW_FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                filter === key
                  ? "bg-[var(--ink)] text-white"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {pagedReviews.length === 0 ? (
        <div className="p-12 text-center space-y-2">
          <ChatIcon className="w-8 h-8 text-[var(--muted)] mx-auto" />
          <p className="text-base font-bold text-[var(--ink)]">No guest reviews in this view</p>
          <p className="text-sm text-[var(--muted)]">
            {reviews.length === 0
              ? "Guest reviews will appear here after completed stays."
              : "Try switching the filter to see other guest reviews."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--rule)]">
          {pagedReviews.map((review) => {
            const isEditingThis = activeEditorId === review._id;
            const isBusy = busyReviewId === review._id;
            const hasReply = Boolean(review.moderatorReply?.text);
            const trimmedLength = draftText.trim().length;

            return (
              <article key={review._id} className="p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5 text-sm">
                      <span className="font-semibold text-[var(--ink)]">
                        {getGuestAuthorLabel(review.userId)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink)] tabular-nums">
                        <StarIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
                        <span>{review.rating} / 5</span>
                      </span>
                    </div>
                    {review.createdAt && (
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        Posted {formatShortIsoDate(review.createdAt)}
                      </p>
                    )}
                  </div>

                  {!hasReply && !isEditingThis && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openComposer(review, "create")}
                      className="h-9 px-4 rounded-full border border-[var(--ink)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--ink)] hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <ReplyIcon className="w-3.5 h-3.5" />
                      <span>Reply</span>
                    </button>
                  )}
                </div>

                <p className="text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
                  {review.comment || "No written comment provided."}
                </p>

                {hasReply && !isEditingThis && review.moderatorReply && (
                  <div className="border-l-2 border-[var(--terracotta)] bg-[var(--panel-gray)]/60 pl-4 pr-4 py-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                        <ReplyIcon className="w-3.5 h-3.5 text-[var(--terracotta)] shrink-0" />
                        <span>
                          Response from{" "}
                          {review.moderatorReply.moderatorName || "Hotel Management"}
                        </span>
                      </span>
                      <span className="text-[var(--muted)]">
                        {formatShortIsoDate(
                          review.moderatorReply.updatedAt || review.moderatorReply.repliedAt
                        )}
                        {review.moderatorReply.updatedAt ? " · Edited" : ""}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
                      {review.moderatorReply.text}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openComposer(review, "edit")}
                        className="text-xs font-semibold text-[var(--ink)] underline underline-offset-4 hover:text-[var(--terracotta)] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        Edit Reply
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setDeleteError(null);
                          setConfirmDeleteReviewId(review._id);
                        }}
                        className="text-xs font-semibold text-[var(--status-alert)] underline underline-offset-4 hover:opacity-80 transition-opacity cursor-pointer disabled:opacity-40"
                      >
                        Delete Reply
                      </button>
                    </div>
                  </div>
                )}

                {isEditingThis && (
                  <form
                    onSubmit={(e) => void handleSubmitReply(e, review._id)}
                    className="border border-[var(--rule)] bg-[var(--panel-gray)]/40 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`reply-input-${review._id}`}
                        className="text-xs font-semibold text-[var(--ink)]"
                      >
                        {editorMode === "edit" ? "Edit hotel response" : "Write hotel response"}
                      </label>
                      <span className="text-xs text-[var(--muted)] tabular-nums">
                        {draftText.length} / {MAX_REPLY_LENGTH}
                      </span>
                    </div>

                    <textarea
                      id={`reply-input-${review._id}`}
                      rows={3}
                      maxLength={MAX_REPLY_LENGTH}
                      value={draftText}
                      onChange={(e) => {
                        setDraftText(e.target.value);
                        if (draftError) setDraftError(null);
                      }}
                      placeholder="Thank the guest and address any feedback professionally…"
                      className="w-full border border-[var(--rule)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--ink)] resize-y"
                      disabled={isBusy}
                    />

                    {draftError && (
                      <p role="alert" className="text-xs text-[var(--status-alert)]">
                        {draftError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={closeComposer}
                        className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isBusy || trimmedLength === 0 || trimmedLength > MAX_REPLY_LENGTH}
                        className="h-9 px-5 rounded-full bg-[var(--ink)] text-white hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isBusy
                          ? "Saving…"
                          : editorMode === "edit"
                            ? "Save Changes"
                            : "Post Reply"}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}

      {filteredReviews.length > REVIEWS_PAGE_SIZE && (
        <div className="px-6 py-4 border-t border-[var(--rule)] flex items-center justify-between text-sm tabular-nums">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="border border-[var(--rule)] hover:border-[var(--ink)] px-4 py-1.5 rounded-full disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <span className="text-xs text-[var(--muted)]">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="border border-[var(--rule)] hover:border-[var(--ink)] px-4 py-1.5 rounded-full disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      )}

      <EditorialConfirmDialog
        isOpen={Boolean(confirmDeleteReviewId)}
        title="Remove hotel response?"
        description="This response will be removed from the public hotel listing. You can write a new reply at any time."
        confirmLabel="Remove Reply"
        busyLabel="Removing…"
        tone="danger"
        busy={Boolean(confirmDeleteReviewId && busyReviewId === confirmDeleteReviewId)}
        error={deleteError}
        onClose={() => {
          setConfirmDeleteReviewId(null);
          setDeleteError(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
