"use client";

import { useState, type FormEvent } from "react";
import {
  createBookingReviewClient,
  deleteReviewClient,
  updateReviewClient,
} from "@/lib/reviews";
import type { HotelReview } from "@/types/reviews";

const MAX_COMMENT_LENGTH = 1000;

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
  const normalizedStatus = bookingStatus.toLowerCase();
  const hasCheckedOut =
    normalizedStatus === "completed" ||
    (!Number.isNaN(new Date(checkOutDate).getTime()) &&
      new Date() >= new Date(checkOutDate));

  const [review, setReview] = useState<HotelReview | null>(initialReview);
  const [isEditing, setIsEditing] = useState<boolean>(!initialReview);
  const [rating, setRating] = useState<number>(initialReview?.rating ?? 5);
  const [comment, setComment] = useState<string>(initialReview?.comment ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!hasCheckedOut && !review) {
    return (
      <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] space-y-1">
        <h2 className="text-lg font-normal">Stay Review</h2>
        <p className="text-sm text-[var(--muted)]">
          Reviews unlock after your stay is completed (following check-out).
        </p>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const trimmedComment = comment.trim();
    if (rating < 1 || rating > 5) {
      setErrorMsg("Rating must be between 1 and 5.");
      return;
    }
    if (!trimmedComment) {
      setErrorMsg("Please enter a review comment.");
      return;
    }
    if (trimmedComment.length > MAX_COMMENT_LENGTH) {
      setErrorMsg(
        `Review must be ${MAX_COMMENT_LENGTH} characters or fewer.`
      );
      return;
    }

    setSubmitting(true);
    try {
      if (review?._id) {
        const updated = await updateReviewClient(review._id, {
          rating,
          comment: trimmedComment,
        });
        setReview(updated);
        setComment(updated.comment ?? trimmedComment);
        setRating(updated.rating ?? rating);
        setIsEditing(false);
        setStatusMsg("Your review has been updated.");
      } else {
        const created = await createBookingReviewClient(bookingId, {
          rating,
          comment: trimmedComment,
        });
        setReview(created);
        setComment(created.comment ?? trimmedComment);
        setRating(created.rating ?? rating);
        setIsEditing(false);
        setStatusMsg("Your review has been submitted.");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save your review."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!review?._id) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setDeleting(true);
    try {
      await deleteReviewClient(review._id);
      setReview(null);
      setRating(5);
      setComment("");
      setConfirmDelete(false);
      setIsEditing(true);
      setStatusMsg("Your review has been deleted.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not delete your review."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-normal">Your Stay Review</h2>
        {review && !isEditing && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRating(review.rating);
                setComment(review.comment);
                setConfirmDelete(false);
                setErrorMsg(null);
                setIsEditing(true);
              }}
              className="border border-[var(--rule)] px-4 py-1.5 text-xs rounded-full cursor-pointer"
            >
              Edit Review
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="border border-[var(--rule)] px-4 py-1.5 text-xs rounded-full cursor-pointer"
              >
                Delete Review
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span>Confirm delete?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="border border-[var(--rule)] px-3 py-1 rounded-full cursor-pointer disabled:opacity-40"
                >
                  {deleting ? "Deleting..." : "Yes, Delete"}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="border border-[var(--rule)] px-3 py-1 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <p className="text-sm text-red-600" role="alert">
          {errorMsg}
        </p>
      )}
      {statusMsg && <p className="text-sm">{statusMsg}</p>}

      {review && !isEditing ? (
        <div className="space-y-2 tabular-nums">
          <p className="text-sm font-medium">Rating: {review.rating} / 5</p>
          <p className="text-sm leading-relaxed whitespace-pre-line">
            {review.comment}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="flex flex-col gap-1.5 text-sm max-w-xs">
            <span>Rating (1 to 5)</span>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            >
              <option value={5}>5 — Excellent</option>
              <option value={4}>4 — Good</option>
              <option value={3}>3 — Average</option>
              <option value={2}>2 — Poor</option>
              <option value={1}>1 — Very Poor</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="flex items-center justify-between">
              <span>Review Comment</span>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {comment.length} / {MAX_COMMENT_LENGTH}
              </span>
            </span>
            <textarea
              rows={4}
              maxLength={MAX_COMMENT_LENGTH}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share details about your stay (up to 1,000 characters)..."
              className="border border-[var(--rule)] bg-transparent p-3 rounded-none"
            />
          </label>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer disabled:opacity-40"
            >
              {submitting
                ? "Saving..."
                : review?._id
                  ? "Save Changes"
                  : "Submit Review"}
            </button>
            {review && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setIsEditing(false);
                  setErrorMsg(null);
                }}
                className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}