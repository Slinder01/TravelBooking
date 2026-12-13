import type { StoryImage } from "@/app/(platform)/journal/StoryImages";
import { itinerariesApi } from "@/lib/itineraries-api";
import { fetchWithSession } from "@/lib/session-refresh";
import type { ItinerarySummaryItem } from "@/types/itineraries";

export type AttachedItinerary = {
  _id: string;
  title: string;
  country: string;
  countries: string[];
  startDate: string;
  dayCount: number;
  visibility: "public" | "private";
};

export type MyPost = {
  _id: string;
  title: string;
  status: "draft" | "published";
  createdAt: string;
  publishedAt?: string;
  likeCount: number;
  commentCount: number;
  itineraryId?: string | null;
};

export type PostDetails = MyPost & {
  body: string;
  tags: string[];
  images?: StoryImage[];
  attachedItinerary?: AttachedItinerary | null;
};

export type PostsResponse = {
  data: MyPost[];
  total: number;
  page: number;
  totalPages: number;
};

export function journalUrl(q: string, tag: string, page = 1) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (tag) params.set("tag", tag);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/journal?${query}` : "/journal";
}

export function parseStoryTags(rawTags: string): string[] {
  return [
    ...new Set(
      rawTags
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
}

export async function fetchMyPosts(
  page: number,
  signal?: AbortSignal
): Promise<PostsResponse> {
  const response = await fetchWithSession(`/api/posts/mine?page=${page}&limit=10`, {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error("Unable to load your posts.");
  }

  return response.json();
}

export async function fetchPostDetails(id: string): Promise<PostDetails> {
  const response = await fetchWithSession(`/api/posts/${id}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to open this story.");
  }

  return response.json();
}

export async function updatePostContent(
  id: string,
  payload: { title: string; body: string; tags: string[]; itineraryId?: string | null }
): Promise<PostDetails> {
  const response = await fetchWithSession(`/api/posts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = result?.message;
    throw new Error(
      Array.isArray(message) ? message.join(", ") : message || "Unable to update story."
    );
  }

  return response.json();
}

export async function attachItineraryToPost(
  postId: string,
  itineraryId: string | null
): Promise<PostDetails> {
  const response = await fetchWithSession(`/api/posts/${postId}/itinerary`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itineraryId }),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = result?.message;
    throw new Error(
      Array.isArray(message)
        ? message.join(", ")
        : message || "Unable to update attached itinerary."
    );
  }

  return response.json();
}

export async function deletePostById(id: string): Promise<void> {
  const response = await fetchWithSession(`/api/posts/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Unable to delete story.");
  }
}

export async function publishPostById(id: string): Promise<void> {
  const response = await fetchWithSession(`/api/posts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "published" }),
  });

  if (!response.ok) {
    throw new Error("Unable to publish this story.");
  }
}

export async function saveStoryDraftOrPost(
  postId: string | null,
  payload: {
    title: string;
    body: string;
    tags: string[];
    status: "draft" | "published";
    itineraryId?: string | null;
  }
): Promise<{ _id: string; images?: StoryImage[]; itineraryId?: string | null }> {
  const response = await fetchWithSession(postId ? `/api/posts/${postId}` : "/api/posts", {
    method: postId ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = result?.message;
    throw new Error(
      Array.isArray(message) ? message.join(", ") : message || "Unable to save story."
    );
  }

  return response.json();
}

export async function fetchUserItinerariesForPicker(): Promise<ItinerarySummaryItem[]> {
  const firstPage = await itinerariesApi.list(1);
  const items = [...firstPage.items];
  const totalPages = Math.min(5, Math.ceil(firstPage.total / Math.max(1, firstPage.limit)));
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) => itinerariesApi.list(i + 2))
    );
    for (const page of rest) {
      items.push(...page.items);
    }
  }
  return items;
}
