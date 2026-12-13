"use client";

import { useState, type FormEvent } from "react";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { RestartIcon, StarIcon, StarOutlineIcon } from "@/components/ui/icons";
import {
  StarRatingPicker,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import {
  createBookingReviewClient,
  deleteReviewClient,
  updateReviewClient,
} from "@/lib/reviews";
import type { HotelReview } from "@/types/reviews";
import { cn } from "@/lib/utils";

const MAX_COMMENT_LENGTH = 1000;

function hasBookingCheckedOut(bookingStatus: string, checkOutDate: string): boolean {
  const normalizedStatus = bookingStatus.toLowerCase();
  if (normalizedStatus === "completed") return true;
  if (normalizedStatus !== "confirmed") return false;
  const dt = new Date(checkOutDate);
  return !Number.isNaN(dt.getTime()) && new Date() >= dt;
}

function ReviewHeaderActions({
  confirmDelete,
  deleting,
  onEdit,
  onAskDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  confirmDelete: boolean;
  deleting: boolean;
  onEdit: () => void;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onEdit}
        className={cn(
          "border border-[var(--rule)] hover:border-[var(--ink)] bg-white text-[var(--ink)] px-4 py-1.5 text-xs font-semibold rounded-full cursor-pointer",
          TACTILE_BUTTON
        )}
      >
        Edit Review
      </button>
      <AnimatePresence mode="wait" initial={false}>
        {!confirmDelete ? (
          <m.button
            key="ask"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            type="button"
            onClick={onAskDelete}
            className={cn(
              "border border-[var(--status-alert)]/40 hover:border-[var(--status-alert)] text-[var(--status-alert)] hover:bg-[var(--status-alert-bg)] px-4 py-1.5 text-xs font-semibold rounded-full cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            Delete Review
          </m.button>
        ) : (
          <m.div
            key="confirm"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            className="flex items-center gap-2 text-xs"
          >
            <span className="text-[var(--muted)]">Confirm delete?</span>
            <button
              type="button"
              disabled={deleting}
              onClick={onConfirmDelete}
              className={cn(
                "bg-[var(--status-alert)] text-white px-3.5 py-1.5 font-semibold rounded-full inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45",
                TACTILE_BUTTON
              )}
            >
              {deleting && <RestartIcon className="w-3 h-3 animate-spin" />}
              <span>{deleting ? "Deleting…" : "Yes, Delete"}</span>
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={onCancelDelete}
              className={cn(
                "border border-[var(--rule)] hover:border-[var(--ink)] bg-white px-3 py-1.5 font-medium rounded-full cursor-pointer",
                TACTILE_BUTTON
              )}
            >
              Cancel
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ReviewForm({
  rating,
  comment,
  submitting,
  isUpdating,
  hasExistingReview,
  onRatingChange,
  onCommentChange,
  onSubmit,
  onCancel,
}: {
  rating: number;
  comment: string;
  submitting: boolean;
  isUpdating: boolean;
  hasExistingReview: boolean;
  onRatingChange: (val: number) => void;
  onCommentChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}) {
  const submitLabel = submitting
    ? "Saving…"
    : isUpdating
      ? "Save Changes"
      : "Submit Review";

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <span className="block text-sm font-semibold text-[var(--ink)]">Overall Rating</span>
        <StarRatingPicker
          value={rating}
          onChange={onRatingChange}
          disabled={submitting}
        />
      </div>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="flex items-center justify-between font-semibold text-[var(--ink)]">
          <span>Review Comment</span>
          <span className="text-xs font-normal text-[var(--muted)] tabular-nums">
            {comment.length} / {MAX_COMMENT_LENGTH}
          </span>
        </span>
        <textarea
          rows={4}
          maxLength={MAX_COMMENT_LENGTH}
          value={comment}
          disabled={submitting}
          onChange={(e) => onCommentChange(e.target.value)}
          placeholder="Share details about your stay (up to 1,000 characters)..."
          className="border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white p-3.5 rounded-none transition-colors"
        />
      </label>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className={cn(
            "h-11 px-6 bg-[var(--ink)] hover:bg-[var(--midnight)] text-white text-sm font-bold rounded-full inline-flex items-center gap-2 cursor-pointer disabled:opacity-45",
            TACTILE_BUTTON
          )}
        >
          {submitting && <RestartIcon className="w-4 h-4 animate-spin" />}
          <span>{submitLabel}</span>
        </button>
        {hasExistingReview && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className={cn(
              "h-11 px-5 border border-[var(--rule)] hover:border-[var(--ink)] bg-white text-[var(--ink)] text-sm font-semibold rounded-full cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function BookingReviewPanel({
  bookingId,
  bookingStatus,
  checkOutDate,
  initialReview = null,
}: {
  bookingId: string;
  bookingStatus: string;
  checkOutDate: string;
  initialReview?: HotelReview | null;
}) {
  const hasCheckedOut = hasBookingCheckedOut(bookingStatus, checkOutDate);
  const [review, setReview] = useState<HotelReview | null>(initialReview);
  const [isEditing, setIsEditing] = useState<boolean>(!initialReview);
  const [rating, setRating] = useState<number>(initialReview?.rating ?? 5);
  const [comment, setComment] = useState<string>(initialReview?.comment ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!hasCheckedOut && !review) {
    return (
      <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] space-y-1">
        <h2 className="text-lg font-bold text-[var(--ink)]">Stay Review</h2>
        <p className="text-sm text-[var(--muted)]">
          Reviews unlock after your stay is completed (following check-out).
        </p>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedComment = comment.trim();
    if (rating < 1 || rating > 5) {
      setErrorMsg("Rating must be between 1 and 5.");
      return;
    }
    if (trimmedComment.length > MAX_COMMENT_LENGTH) {
      setErrorMsg(`Review must be ${MAX_COMMENT_LENGTH} characters or fewer.`);
      return;
    }

    setSubmitting(true);
    try {
      const wasUpdate = Boolean(review?._id);
      const saved = review?._id
        ? await updateReviewClient(review._id, { rating, comment: trimmedComment })
        : await createBookingReviewClient(bookingId, { rating, comment: trimmedComment });
      setReview(saved);
      setComment(saved.comment ?? trimmedComment);
      setRating(saved.rating ?? rating);
      setIsEditing(false);
      toast.success(wasUpdate ? "Your review has been updated." : "Your review has been submitted.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save your review.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!review?._id) return;
    setErrorMsg(null);
    setDeleting(true);
    try {
      await deleteReviewClient(review._id);
      setReview(null);
      setRating(5);
      setComment("");
      setConfirmDelete(false);
      setIsEditing(true);
      toast.success("Your review has been deleted.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not delete your review.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="border border-[var(--rule)] bg-[var(--panel-gray)]/60 p-6 sm:p-7 rounded-none rounded-br-[25px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-[var(--ink)]">Your Stay Review</h2>
        {review && !isEditing && (
          <ReviewHeaderActions
            confirmDelete={confirmDelete}
            deleting={deleting}
            onEdit={() => {
              setRating(review.rating);
              setComment(review.comment);
              setConfirmDelete(false);
              setErrorMsg(null);
              setIsEditing(true);
            }}
            onAskDelete={() => setConfirmDelete(true)}
            onConfirmDelete={handleDelete}
            onCancelDelete={() => setConfirmDelete(false)}
          />
        )}
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="text-xs font-medium text-[var(--status-alert)] bg-[var(--status-alert-bg)] border border-[var(--status-alert)] px-4 py-3"
        >
          {errorMsg}
        </p>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {review && !isEditing ? (
          <m.div
            key="review-read"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="space-y-2.5 tabular-nums"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) =>
                  star <= review.rating ? (
                    <StarIcon key={star} className="w-4 h-4 text-[var(--terracotta)]" />
                  ) : (
                    <StarOutlineIcon key={star} className="w-4 h-4 text-[var(--rule)]" />
                  )
                )}
              </span>
              <span className="text-xs font-bold text-[var(--ink)]">
                {review.rating} / 5
              </span>
            </div>
            <p className="text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
              {review.comment}
            </p>
          </m.div>
        ) : (
          <m.div
            key="review-edit"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          >
            <ReviewForm
              rating={rating}
              comment={comment}
              submitting={submitting}
              isUpdating={Boolean(review?._id)}
              hasExistingReview={Boolean(review)}
              onRatingChange={setRating}
              onCommentChange={setComment}
              onSubmit={handleSubmit}
              onCancel={() => {
                setIsEditing(false);
                setErrorMsg(null);
              }}
            />
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}
