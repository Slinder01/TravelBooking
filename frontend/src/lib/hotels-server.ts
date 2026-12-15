import "server-only";
import { cookies } from "next/headers";
import {
  AvailableRoomsResponse,
  HotelItem,
  HotelRoom,
  HotelSearchParams,
} from "@/types/hotels";

const BACKEND_BASE_URL = (
  process.env.BACKEND_URL || "http://localhost:3001"
).replace(/\/+$/, "");

function buildSearchQuery(params: HotelSearchParams): string {
  const query = new URLSearchParams();

  if (params.destination?.trim()) {
    query.set("destination", params.destination.trim());
  }
  if (params.city?.trim()) {
    query.set("city", params.city.trim());
  }
  if (params.checkIn?.trim()) {
    query.set("checkIn", params.checkIn.trim());
  }
  if (params.checkOut?.trim()) {
    query.set("checkOut", params.checkOut.trim());
  }
  if (typeof params.guests === "number" && params.guests > 0) {
    query.set("guests", String(params.guests));
  }
  if (typeof params.rooms === "number" && params.rooms > 0) {
    query.set("rooms", String(params.rooms));
  }
  if (typeof params.minPrice === "number" && !Number.isNaN(params.minPrice)) {
    query.set("minPrice", String(params.minPrice));
  }
  if (typeof params.maxPrice === "number" && !Number.isNaN(params.maxPrice)) {
    query.set("maxPrice", String(params.maxPrice));
  }
  if (typeof params.minRating === "number" && !Number.isNaN(params.minRating)) {
    query.set("minRating", String(params.minRating));
  }
  if (params.sortBy?.trim()) {
    query.set("sortBy", params.sortBy.trim());
  }

  const qs = query.toString();
  return qs ? `?${qs}` : "";
}

function normalizeHotelArray(payload: unknown): HotelItem[] {
  if (Array.isArray(payload)) {
    return payload as HotelItem[];
  }
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data as HotelItem[];
    if (Array.isArray(record.hotels)) return record.hotels as HotelItem[];
    if (Array.isArray(record.items)) return record.items as HotelItem[];
    if (Array.isArray(record.results)) return record.results as HotelItem[];
  }
  return [];
}

export async function fetchAllHotelsServer(): Promise<HotelItem[]> {
  try {
    const cookieHeader = (await cookies()).toString();
    const url = `${BACKEND_BASE_URL}/api/hotels`;
    const response = await fetch(url, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
    });
    if (!response.ok) {
      return [];
    }
    const data: unknown = await response.json();
    return normalizeHotelArray(data);
  } catch {
    return [];
  }
}

export async function fetchHotelsForSearch(
  params: HotelSearchParams = {}
): Promise<HotelItem[]> {
  try {
    const url = `${BACKEND_BASE_URL}/api/hotels/search${buildSearchQuery(params)}`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      return [];
    }
    const data: unknown = await response.json();
    return normalizeHotelArray(data);
  } catch {
    return [];
  }
}

export async function fetchHotelByIdServer(
  hotelId: string
): Promise<HotelItem | null> {
  if (!hotelId) return null;
  try {
    const url = `${BACKEND_BASE_URL}/api/hotels/${encodeURIComponent(hotelId)}`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as HotelItem;
  } catch {
    return null;
  }
}

export async function fetchAvailableRoomsServer(
  hotelId: string,
  checkIn?: string,
  checkOut?: string
): Promise<HotelRoom[]> {
  if (!hotelId) return [];
  try {
    const query = new URLSearchParams();
    if (checkIn?.trim()) query.set("checkIn", checkIn.trim());
    if (checkOut?.trim()) query.set("checkOut", checkOut.trim());
    const qs = query.toString() ? `?${query.toString()}` : "";

    const url = `${BACKEND_BASE_URL}/api/hotels/${encodeURIComponent(hotelId)}/rooms/available${qs}`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      return [];
    }

    const payload: unknown = await response.json();
    if (Array.isArray(payload)) {
      return payload as HotelRoom[];
    }
    if (payload && typeof payload === "object") {
      const record = payload as AvailableRoomsResponse & Record<string, unknown>;
      if (Array.isArray(record.rooms)) return record.rooms;
      if (Array.isArray(record.availableRooms)) {
        return record.availableRooms as HotelRoom[];
      }
      if (Array.isArray(record.data)) return record.data as HotelRoom[];
    }
    return [];
  } catch {
    return [];
  }
}