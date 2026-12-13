import type { HotelItem } from "@/types/hotels";
import type { ItinerarySummaryItem } from "@/types/itineraries";
import { fetchWithSession } from "./session-refresh";

export type FavouriteItemType = "hotel" | "itinerary";
export type FavouriteFilterType = "all" | FavouriteItemType;

export interface FavouriteHotelEntry {
  _id: string;
  itemType: "hotel";
  itemId: string;
  createdAt: string;
  item: HotelItem;
}

export interface FavouriteItineraryEntry {
  _id: string;
  itemType: "itinerary";
  itemId: string;
  createdAt: string;
  item: ItinerarySummaryItem;
}

export type FavouriteEntry = FavouriteHotelEntry | FavouriteItineraryEntry;

export interface PaginatedFavouritesResponse {
  items: FavouriteEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FavouriteIdsResponse {
  hotelIds: string[];
  itineraryIds: string[];
}

export class FavouritesApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "FavouritesApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchWithSession(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new FavouritesApiError(
      0,
      "We could not reach the server. Check your connection and try again."
    );
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const raw = payload?.message;
    const message =
      (Array.isArray(raw) ? raw.join(". ") : raw) ||
      (res.status === 401
        ? "Please sign in to manage your saved items."
        : "Something went wrong. Please try again.");
    throw new FavouritesApiError(res.status, message);
  }
  return payload as T;
}

export async function fetchFavouriteIds(): Promise<FavouriteIdsResponse> {
  return request<FavouriteIdsResponse>("/api/favourites/ids", {
    method: "GET",
  });
}

export async function fetchFavourites(params?: {
  type?: FavouriteFilterType;
  page?: number;
  limit?: number;
}): Promise<PaginatedFavouritesResponse> {
  const query = new URLSearchParams();
  if (params?.type) query.set("type", params.type);
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return request<PaginatedFavouritesResponse>(
    `/api/favourites${qs ? `?${qs}` : ""}`,
    { method: "GET" }
  );
}

export async function addFavourite(
  itemType: FavouriteItemType,
  itemId: string
): Promise<{ saved: true; favourite: unknown }> {
  return request<{ saved: true; favourite: unknown }>("/api/favourites", {
    method: "POST",
    body: JSON.stringify({ itemType, itemId }),
  });
}

export async function removeFavourite(
  itemType: FavouriteItemType,
  itemId: string
): Promise<{ saved: false }> {
  return request<{ saved: false }>(
    `/api/favourites/${encodeURIComponent(itemType)}/${encodeURIComponent(itemId)}`,
    { method: "DELETE" }
  );
}
