"use client";

import { ContentActions } from "@/components/content-actions";
import { ReplyIcon } from "@/components/ui/icons";
import { useState } from "react";
import type { HotelReview } from "@/types/reviews";

const REVIEW_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function formatReviewDate(iso: string): string {
  const dt = new Date(iso);
  return Number.isNaN(dt.getTime()) ? "" : REVIEW_DATE_FORMATTER.format(dt);
}

const PAGE_SIZE = 10;

function getAuthorLabel(userId: HotelReview["userId"]): string {
  if (!userId) return "Verified Guest";
  if (typeof userId === "string") return `Guest (${userId.slice(-6)})`;
  return userId.name || userId.email || "Verified Guest";
}

export function HotelReviewsSection({
  initialReviews,
  initialAverageRating,
  initialReviewCount,
}: {
  initialReviews: HotelReview[];
  initialAverageRating: number | null;
  initialReviewCount: number;
}) {
  const [page, setPage] = useState(1);

  const totalReviews =
    initialReviews.length > 0 ? initialReviews.length : initialReviewCount;
  const computedAvg =
    initialReviews.length > 0
      ? Number(
          (
            initialReviews.reduce((sum, r) => sum + (r.rating || 0), 0) /
            initialReviews.length
          ).toFixed(1)
        )
      : totalReviews > 0 &&
          initialAverageRating !== null &&
          initialAverageRating > 0
        ? initialAverageRating
        : null;

  const totalPages = Math.max(1, Math.ceil(initialReviews.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleReviews = initialReviews.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  return (
    <section className="space-y-4 border-t border-[var(--rule)] pt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="text-2xl font-normal">Guest Reviews</h2>
        <div className="text-sm text-[var(--muted)] tabular-nums">
          {computedAvg !== null && totalReviews > 0
            ? `${computedAvg.toFixed(1)} / 5`
            : "No rating yet"}{" "}
          • {totalReviews} {totalReviews === 1 ? "review" : "reviews"}
        </div>
      </div>

      {visibleReviews.length === 0 ? (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px]">
          <p className="text-sm text-[var(--muted)]">
            No reviews have been posted for this hotel yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleReviews.map((review) => (
            <article
              key={review._id}
              className="border border-[var(--rule)] bg-[var(--panel-gray)] p-5 rounded-none rounded-br-[25px] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
                <span className="font-medium">
                  {getAuthorLabel(review.userId)} • {review.rating} / 5
                </span>
                {review.createdAt && (
                  <span className="text-[var(--muted)]">
                    {formatReviewDate(review.createdAt)}
                  </span>
                )}
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line">
                {review.comment}
              </p>
              {review.moderatorReply?.text && (
                <div className="mt-3 border-l-2 border-[var(--terracotta)] bg-white/80 pl-4 pr-4 py-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                      <ReplyIcon className="w-3.5 h-3.5 text-[var(--terracotta)] shrink-0" />
                      <span>
                        Response from{" "}
                        {review.moderatorReply.moderatorName || "Hotel Management"}
                      </span>
                    </span>
                    <span className="text-[var(--muted)]">
                      {formatReviewDate(
                        review.moderatorReply.updatedAt ||
                          review.moderatorReply.repliedAt
                      )}
                      {review.moderatorReply.updatedAt ? " · Edited" : ""}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
                    {review.moderatorReply.text}
                  </p>
                </div>
              )}
              <ContentActions type="review" id={review._id} />
            </article>
          ))}
        </div>
      )}

      {initialReviews.length > PAGE_SIZE && (
        <div className="flex items-center justify-between pt-2 text-sm tabular-nums">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="border border-[var(--rule)] px-4 py-1.5 rounded-full disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-[var(--muted)]">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="border border-[var(--rule)] px-4 py-1.5 rounded-full disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}