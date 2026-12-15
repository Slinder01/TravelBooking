import { fetchWithSession } from "@/lib/session-refresh";
import type {
    HotelReview,
    HotelReviewsSummary,
    UpsertReviewPayload,
  } from "@/types/reviews";
  
  const PUBLIC_API_BASE = (
    process.env.NEXT_PUBLIC_API_URL || ""
  ).replace(/\/+$/, "");
  
  const SERVER_API_BASE = (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3001"
  ).replace(/\/+$/, "");
  
  function normalizeReviewsArray(payload: unknown): HotelReview[] {
    let list: HotelReview[] = [];
    if (Array.isArray(payload)) {
      list = payload as HotelReview[];
    } else if (payload && typeof payload === "object") {
      const record = payload as Record<string, unknown>;
      if (Array.isArray(record.reviews)) list = record.reviews as HotelReview[];
      else if (Array.isArray(record.data)) list = record.data as HotelReview[];
      else if (Array.isArray(record.items)) list = record.items as HotelReview[];
    }
  
    return [...list].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }
  
  export function buildReviewsSummary(
    reviews: HotelReview[],
    fallbackAverage?: number,
    fallbackCount?: number
  ): HotelReviewsSummary {
    const sorted = normalizeReviewsArray(reviews);
    if (sorted.length > 0) {
      const sum = sorted.reduce(
        (acc, item) => acc + (typeof item.rating === "number" ? item.rating : 0),
        0
      );
      return {
        reviews: sorted,
        averageRating: Number((sum / sorted.length).toFixed(1)),
        reviewCount: sorted.length,
      };
    }
  
    const normalizedCount =
      typeof fallbackCount === "number" &&
      !Number.isNaN(fallbackCount) &&
      fallbackCount > 0
        ? fallbackCount
        : 0;
    const normalizedAverage =
      normalizedCount > 0 &&
      typeof fallbackAverage === "number" &&
      !Number.isNaN(fallbackAverage) &&
      fallbackAverage > 0
        ? fallbackAverage
        : null;

    return {
      reviews: [],
      averageRating: normalizedAverage,
      reviewCount: normalizedCount,
    };
  }
  
  export async function fetchHotelReviewsServer(
    hotelId: string,
    fallbackAverage?: number,
    fallbackCount?: number
  ): Promise<HotelReviewsSummary> {
    if (!hotelId) {
      return buildReviewsSummary([], fallbackAverage, fallbackCount);
    }
    try {
      const res = await fetch(
        `${SERVER_API_BASE}/api/hotels/${encodeURIComponent(hotelId)}/reviews`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        return buildReviewsSummary([], fallbackAverage, fallbackCount);
      }
      const raw: unknown = await res.json();
      const sorted = normalizeReviewsArray(raw);
      return buildReviewsSummary(sorted, fallbackAverage, fallbackCount);
    } catch {
      return buildReviewsSummary([], fallbackAverage, fallbackCount);
    }
  }
  
  async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
    try {
      const data = await res.json();
      if (typeof data?.message === "string") return data.message;
      if (Array.isArray(data?.message) && data.message.length > 0) {
        return String(data.message[0]);
      }
    } catch {
      // Ignore JSON parse failure
    }
    return fallback;
  }
  
  export async function createBookingReviewClient(
    bookingId: string,
    payload: UpsertReviewPayload
  ): Promise<HotelReview> {
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/hotel-bookings/${encodeURIComponent(bookingId)}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to submit review."));
    }
    return (await res.json()) as HotelReview;
  }
  
  export async function updateReviewClient(
    reviewId: string,
    payload: UpsertReviewPayload
  ): Promise<HotelReview> {
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/reviews/${encodeURIComponent(reviewId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to update review."));
    }
    return (await res.json()) as HotelReview;
  }
  
  export async function deleteReviewClient(reviewId: string): Promise<void> {
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/reviews/${encodeURIComponent(reviewId)}`,
      {
        method: "DELETE",
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to delete review."));
    }
  }

  export async function fetchHotelReviewsClient(hotelId: string): Promise<HotelReview[]> {
    if (!hotelId) return [];
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/hotels/${encodeURIComponent(hotelId)}/reviews`,
      {
        method: "GET",
        cache: "no-store",
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to load hotel reviews."));
    }
    const raw: unknown = await res.json();
    return normalizeReviewsArray(raw);
  }

  export async function replyToReviewClient(
    reviewId: string,
    text: string
  ): Promise<HotelReview> {
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/reviews/${encodeURIComponent(reviewId)}/reply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to post reply."));
    }
    return (await res.json()) as HotelReview;
  }

  export async function updateReviewReplyClient(
    reviewId: string,
    text: string
  ): Promise<HotelReview> {
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/reviews/${encodeURIComponent(reviewId)}/reply`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to update reply."));
    }
    return (await res.json()) as HotelReview;
  }

  export async function deleteReviewReplyClient(
    reviewId: string
  ): Promise<HotelReview> {
    const res = await fetchWithSession(
      `${PUBLIC_API_BASE}/api/reviews/${encodeURIComponent(reviewId)}/reply`,
      {
        method: "DELETE",
      }
    );
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Failed to remove reply."));
    }
    return (await res.json()) as HotelReview;
  }