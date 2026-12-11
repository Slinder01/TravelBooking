import { cookies } from "next/headers";
import { ETicketPayload, FlightBookingRecord } from "@/types/flights";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:3001";

export type ServerBookingResult =
  | { success: true; booking: FlightBookingRecord }
  | { success: false; reason: "unauthorized" | "forbidden" | "not_found" | "error"; message?: string };

export type ServerMyBookingsResult =
  | { success: true; bookings: FlightBookingRecord[] }
  | { success: false; reason: "unauthorized" | "error"; message?: string };

export type ServerETicketResult =
  | { success: true; eTicket: ETicketPayload }
  | { success: false; reason: "unauthorized" | "not_confirmed" | "not_found" | "error"; message?: string };

async function fetchWithCookie(path: string): Promise<Response> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  return fetch(`${BACKEND_URL}${path}`, {
    headers: {
      Accept: "application/json",
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    cache: "no-store",
  });
}

export async function fetchFlightBookingServer(id: string): Promise<ServerBookingResult> {
  try {
    const res = await fetchWithCookie(`/api/flight-bookings/${id}`);
    if (res.status === 401) return { success: false, reason: "unauthorized" };
    if (res.status === 403) return { success: false, reason: "forbidden" };
    if (res.status === 404) return { success: false, reason: "not_found" };
    if (!res.ok) return { success: false, reason: "error", message: `HTTP ${res.status}` };
    const booking: FlightBookingRecord = await res.json();
    return { success: true, booking };
  } catch (err) {
    return { success: false, reason: "error", message: err instanceof Error ? err.message : "Network error" };
  }
}

export async function fetchMyBookingsServer(status?: string): Promise<ServerMyBookingsResult> {
  try {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = await fetchWithCookie(`/api/flight-bookings${query}`);
    if (res.status === 401) return { success: false, reason: "unauthorized" };
    if (!res.ok) return { success: false, reason: "error", message: `HTTP ${res.status}` };
    const bookings: FlightBookingRecord[] = await res.json();
    return { success: true, bookings };
  } catch (err) {
    return { success: false, reason: "error", message: err instanceof Error ? err.message : "Network error" };
  }
}

export async function fetchETicketServer(id: string): Promise<ServerETicketResult> {
  try {
    const res = await fetchWithCookie(`/api/flight-bookings/${id}/e-ticket`);
    if (res.status === 401) return { success: false, reason: "unauthorized" };
    if (res.status === 400) return { success: false, reason: "not_confirmed" };
    if (res.status === 404) return { success: false, reason: "not_found" };
    if (!res.ok) return { success: false, reason: "error", message: `HTTP ${res.status}` };
    const eTicket: ETicketPayload = await res.json();
    return { success: true, eTicket };
  } catch (err) {
    return { success: false, reason: "error", message: err instanceof Error ? err.message : "Network error" };
  }
}
