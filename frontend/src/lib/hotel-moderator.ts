import type { HotelItem } from "@/types/hotels";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"
).replace(/\/+$/, "");

export interface CancellationTierInput {
  daysBeforeCheckIn: number;
  refundPercentage: number;
}

export interface CreateHotelPayload {
  name: string;
  description: string;
  city: string;
  country: string;
  address: string;
  checkInTime: string;
  checkOutTime: string;
  images?: string[];
}

export interface CreateRoomPayload {
  roomNumber: string;
  type: string;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
}

export interface CreateRoomAvailabilityPayload {
  date: string;
  startDate?: string;
  endDate?: string;
  availableCount: number;
  price: number;
  isBlocked?: boolean;
}

export interface UpdateRoomAvailabilityPayload {
  startDate?: string;
  endDate?: string;
  availableCount?: number;
}

async function parseErr(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.message === "string") return body.message;
    if (Array.isArray(body?.message) && body.message.length > 0) {
      return String(body.message[0]);
    }
  } catch {
    // Ignore non-JSON response
  }
  return fallback;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(await parseErr(res, `Request failed (${res.status})`));
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export function listHotelsClient(): Promise<HotelItem[]> {
  return apiFetch<HotelItem[]>("/api/hotels", { cache: "no-store" });
}

export function getHotelDetailsClient(hotelId: string): Promise<HotelItem> {
  return apiFetch<HotelItem>(`/api/hotels/${encodeURIComponent(hotelId)}`, {
    cache: "no-store",
  });
}

export function createHotelClient(payload: CreateHotelPayload): Promise<HotelItem> {
  return apiFetch<HotelItem>("/api/hotels", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateHotelClient(
  hotelId: string,
  payload: Partial<CreateHotelPayload>
): Promise<HotelItem> {
  return apiFetch<HotelItem>(`/api/hotels/${encodeURIComponent(hotelId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updateHotelPoliciesClient(
  hotelId: string,
  payload: {
    checkInTime: string;
    checkOutTime: string;
    cancellationTiers: CancellationTierInput[];
  }
): Promise<unknown> {
  return apiFetch(`/api/hotels/${encodeURIComponent(hotelId)}/policies`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function createRoomClient(
  hotelId: string,
  payload: CreateRoomPayload
): Promise<unknown> {
  return apiFetch(`/api/hotels/${encodeURIComponent(hotelId)}/rooms`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateRoomClient(
  hotelId: string,
  roomId: string,
  payload: Partial<CreateRoomPayload>
): Promise<unknown> {
  return apiFetch(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteRoomClient(hotelId: string, roomId: string): Promise<unknown> {
  return apiFetch(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}`,
    { method: "DELETE" }
  );
}

export function createRoomAvailabilityClient(
  hotelId: string,
  roomId: string,
  payload: CreateRoomAvailabilityPayload
): Promise<unknown> {
  return apiFetch(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}/availability`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function updateRoomAvailabilityClient(
  hotelId: string,
  roomId: string,
  availabilityId: string,
  payload: UpdateRoomAvailabilityPayload
): Promise<unknown> {
  return apiFetch(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}/availability/${encodeURIComponent(availabilityId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function getHotelAvailabilityOverviewClient(
  hotelId: string
): Promise<unknown> {
  return apiFetch(
    `/api/hotels/${encodeURIComponent(hotelId)}/availability`,
    { cache: "no-store" }
  );
}

export function getHotelReservationsClient(
  hotelId: string
): Promise<unknown[]> {
  return apiFetch<unknown[]>(
    `/api/hotels/${encodeURIComponent(hotelId)}/reservations`,
    { cache: "no-store" }
  );
}