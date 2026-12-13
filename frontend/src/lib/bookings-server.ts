"use server";

import { cookies } from "next/headers";
import {
  BookingActionResult,
  CreateHotelBookingInput,
  HotelBookingRecord,
} from "@/types/bookings";

const BACKEND_BASE_URL = (
  process.env.BACKEND_URL || "http://localhost:3001"
).replace(/\/+$/, "");

async function buildCookieHeader(): Promise<string> {
  const cookieStore = await cookies();
  return cookieStore
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
}

async function requireAuth(): Promise<string | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get("access_token")?.value;
  if (!accessToken) {
    return null;
  }
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
  try {
    const res = await fetch(`${BACKEND_BASE_URL}/api/auth/me`, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
    });
    return res.ok ? cookieHeader : null;
  } catch {
    return null;
  }
}

function normalizeBookingsArray(payload: unknown): HotelBookingRecord[] {
  if (Array.isArray(payload)) {
    return payload as HotelBookingRecord[];
  }
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data as HotelBookingRecord[];
    if (Array.isArray(record.bookings))
      return record.bookings as HotelBookingRecord[];
    if (Array.isArray(record.items)) return record.items as HotelBookingRecord[];
  }
  return [];
}

async function extractErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object") {
      const record = data as Record<string, unknown>;
      if (Array.isArray(record.message)) {
        return record.message.map(String).join(", ");
      }
      if (typeof record.message === "string" && record.message.trim()) {
        return record.message;
      }
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return fallback;
}

export async function fetchUserHotelBookingsServer(): Promise<
  HotelBookingRecord[]
> {
  try {
    const cookieHeader = await buildCookieHeader();
    const response = await fetch(`${BACKEND_BASE_URL}/api/hotel-bookings`, {
      cache: "no-store",
      headers: cookieHeader ? { Cookie: cookieHeader } : {},
    });
    if (!response.ok) {
      return [];
    }
    const payload: unknown = await response.json();
    return normalizeBookingsArray(payload);
  } catch {
    return [];
  }
}

export async function fetchHotelBookingByIdServer(
  id: string
): Promise<HotelBookingRecord | null> {
  if (!id) return null;
  try {
    const cookieHeader = await buildCookieHeader();
    const response = await fetch(
      `${BACKEND_BASE_URL}/api/hotel-bookings/${encodeURIComponent(id)}`,
      {
        cache: "no-store",
        headers: cookieHeader ? { Cookie: cookieHeader } : {},
      }
    );
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as HotelBookingRecord;
  } catch {
    return null;
  }
}

export async function createHotelBookingsBatchAction(
  inputs: CreateHotelBookingInput[]
): Promise<BookingActionResult> {
  const cookieHeader = await requireAuth();
  if (!cookieHeader) {
    return {
      ok: false,
      requiresAuth: true,
      message: "Please sign in to reserve rooms.",
    };
  }
  if (!Array.isArray(inputs) || inputs.length === 0) {
    return { ok: false, message: "Select at least one room to book." };
  }

  try {
    const { hotelId, checkInDate, checkOutDate } = inputs[0];
    if (inputs.some(r => r.hotelId !== hotelId || r.checkInDate !== checkInDate || r.checkOutDate !== checkOutDate)) {
      return { ok: false, message: "Choose rooms in one hotel for the same dates." };
    }
    const response = await fetch(`${BACKEND_BASE_URL}/api/hotel-bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        hotelId, checkInDate, checkOutDate,
        rooms: inputs.map(({ roomId, adults, children, childAges }) => ({ roomId, adults, children, childAges })),
      }),
    });
    if (response.status === 401) return { ok: false, requiresAuth: true, message: "Please sign in to reserve rooms." };
    if (!response.ok) return { ok: false, message: await extractErrorMessage(response, "Could not reserve these rooms.") };
    const booking = await response.json() as HotelBookingRecord;
    return { ok: true, booking, bookings: [booking] };
  } catch {
    return {
      ok: false,
      message: "Network error while creating your hotel booking.",
    };
  }
}

export async function cancelHotelBookingAction(
  bookingId: string
): Promise<BookingActionResult> {
  const cookieHeader = await requireAuth();
  if (!cookieHeader) {
    return {
      ok: false,
      requiresAuth: true,
      message: "Please sign in first to cancel this reservation.",
    };
  }
  if (!bookingId) {
    return { ok: false, message: "Missing booking ID." };
  }

  try {
    const response = await fetch(
      `${BACKEND_BASE_URL}/api/hotel-bookings/${encodeURIComponent(bookingId)}/cancel`,
      {
        method: "POST",
        headers: { Cookie: cookieHeader },
      }
    );

    if (response.status === 401) {
      return {
        ok: false,
        requiresAuth: true,
        message: "Please sign in first to cancel this reservation.",
      };
    }

    if (!response.ok) {
      const errMsg = await extractErrorMessage(
        response,
        `Could not cancel booking (${response.status}).`
      );
      return { ok: false, message: errMsg };
    }

    const updated = (await response.json()) as HotelBookingRecord;
    return { ok: true, booking: updated };
  } catch {
    return {
      ok: false,
      message: "Network error while cancelling the reservation.",
    };
  }
}