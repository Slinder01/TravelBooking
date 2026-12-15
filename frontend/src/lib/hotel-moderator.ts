import { fetchWithSession } from "@/lib/session-refresh";
import type { HotelItem, HotelRoom } from "@/types/hotels";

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
  date?: string;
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
  isBlocked?: boolean;
  price?: number;
}

export interface RoomAvailabilityRecord {
  _id: string;
  roomId: string;
  hotelId: string;
  date: string;
  availableCount: number;
  price?: number;
  isBlocked?: boolean;
}

export interface HotelReservationRecord {
  _id: string;
  userId?: string;
  hotelId?: string;
  roomId?: string;
  rooms?: Array<{
    roomId?: string;
    roomNumber?: string;
    adults?: number;
    children?: number;
  }>;
  checkInDate?: string;
  checkOutDate?: string;
  status: string;
  totalPrice?: number;
  currency?: string;
  bookingReference?: string;
  createdAt?: string;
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
  const res = await fetchWithSession(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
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

export async function getHotelDetailsClient(hotelId: string): Promise<HotelItem> {
  const [hotel, withRoomsList] = await Promise.all([
    apiFetch<HotelItem>(`/api/hotels/${encodeURIComponent(hotelId)}`, {
      cache: "no-store",
    }),
    apiFetch<HotelItem[]>("/api/hotels/search?minPrice=0", {
      cache: "no-store",
    }).catch(() => [] as HotelItem[]),
  ]);

  const matched = withRoomsList.find((h) => h._id === hotel._id);
  const rooms: HotelRoom[] =
    hotel.rooms && hotel.rooms.length > 0
      ? hotel.rooms
      : matched?.availableMatchingRooms ?? [];

  return { ...hotel, rooms };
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
): Promise<HotelItem> {
  return apiFetch<HotelItem>(`/api/hotels/${encodeURIComponent(hotelId)}/policies`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function createRoomClient(
  hotelId: string,
  payload: CreateRoomPayload
): Promise<HotelRoom> {
  return apiFetch<HotelRoom>(`/api/hotels/${encodeURIComponent(hotelId)}/rooms`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateRoomClient(
  hotelId: string,
  roomId: string,
  payload: Partial<CreateRoomPayload>
): Promise<HotelRoom> {
  return apiFetch<HotelRoom>(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteRoomClient(hotelId: string, roomId: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}`,
    { method: "DELETE" }
  );
}

export function createRoomAvailabilityClient(
  hotelId: string,
  roomId: string,
  payload: CreateRoomAvailabilityPayload
): Promise<RoomAvailabilityRecord | RoomAvailabilityRecord[]> {
  return apiFetch<RoomAvailabilityRecord | RoomAvailabilityRecord[]>(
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
): Promise<RoomAvailabilityRecord> {
  return apiFetch<RoomAvailabilityRecord>(
    `/api/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}/availability/${encodeURIComponent(availabilityId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function getHotelAvailabilityOverviewClient(
  hotelId: string
): Promise<RoomAvailabilityRecord[]> {
  return apiFetch<RoomAvailabilityRecord[]>(
    `/api/hotels/${encodeURIComponent(hotelId)}/availability`,
    { cache: "no-store" }
  );
}

export function getHotelReservationsClient(
  hotelId: string
): Promise<HotelReservationRecord[]> {
  return apiFetch<HotelReservationRecord[]>(
    `/api/hotels/${encodeURIComponent(hotelId)}/reservations`,
    { cache: "no-store" }
  );
}

export async function uploadHotelPhotoClient(
  hotelId: string,
  file: File
): Promise<HotelItem> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetchWithSession(
    `/api/hotels/${encodeURIComponent(hotelId)}/photos`,
    {
      method: "POST",
      body: formData,
    }
  );
  if (!res.ok) {
    throw new Error(await parseErr(res, `Upload failed (${res.status})`));
  }
  return (await res.json()) as HotelItem;
}

export function removeHotelPhotoClient(
  hotelId: string,
  url: string
): Promise<HotelItem> {
  return apiFetch<HotelItem>(
    `/api/hotels/${encodeURIComponent(hotelId)}/photos`,
    {
      method: "DELETE",
      body: JSON.stringify({ url }),
    }
  );
}
