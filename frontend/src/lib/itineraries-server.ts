import { cacheLife, cacheTag } from "next/cache";
import type { Itinerary, ItinerarySummaryItem, Paginated } from "@/types/itineraries";
import { BACKEND_URL, privateGet, type ServerResult } from "./backend-server";

export type { ServerResult };

export function fetchMyItineraries(page = 1) {
  return privateGet<Paginated<ItinerarySummaryItem>>(`/api/itineraries?page=${page}&limit=10`);
}

export function fetchOwnedItinerary(id: string) {
  return privateGet<Itinerary>(`/api/itineraries/${encodeURIComponent(id)}`);
}

export interface PublicSearchParams {
  city?: string; minDays?: string; maxDays?: string;
  q?: string;
  country?: string;
  sort?: "newest" | "oldest";
  page?: number;
}

/** Public search changes with every query: rendered dynamically (Dynamic SSR). */
export async function searchPublicItineraries(params: PublicSearchParams): Promise<ServerResult<Paginated<ItinerarySummaryItem>>> {
  const query = new URLSearchParams({ page: String(params.page ?? 1), limit: "10" });
  if (params.city) query.set("city", params.city);
  if (params.minDays) query.set("minDays", params.minDays);
  if (params.maxDays) query.set("maxDays", params.maxDays);
  if (params.q) query.set("q", params.q);
  if (params.country) query.set("country", params.country);
  if (params.sort) query.set("sort", params.sort);
  try {
    const res = await fetch(`${BACKEND_URL}/api/itineraries/public/search?${query}`, { cache: "no-store" });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}

/**
 * Public itinerary detail is the same for every visitor, so it is cached and
 * revalidated periodically (ISR-style). Network failures throw so they are never cached.
 */
export async function fetchPublicItinerary(id: string): Promise<Itinerary | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`public-itinerary-${id}`);
  const res = await fetch(`${BACKEND_URL}/api/itineraries/public/${encodeURIComponent(id)}`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Public itinerary request failed with status ${res.status}`);
  return (await res.json()) as Itinerary;
}
