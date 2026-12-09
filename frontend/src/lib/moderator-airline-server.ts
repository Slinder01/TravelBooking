import { cookies } from "next/headers";
import { mapBackendFlightDetail, RawFlightDetail } from "@/lib/flights";
import {
  AirlineRecord,
  ManagedFlightsResponse,
  SessionUser,
} from "@/types/flights";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:3001";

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

export async function fetchSessionUserServer(): Promise<SessionUser | null> {
  try {
    const res = await fetchWithCookie("/api/auth/me");
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.id || !data?.role) return null;
    return {
      id: String(data.id),
      name: String(data.name || "Traveler"),
      email: String(data.email || ""),
      role: data.role,
      phone: data.phone,
      preferredCurrency: data.preferredCurrency,
      mustChangePassword: data.mustChangePassword,
      airlineId: data.airlineId,
      hotelId: data.hotelId,
    };
  } catch {
    return null;
  }
}

export async function fetchManagedFlightsServer(
  airlineId?: string,
  status?: string
): Promise<ManagedFlightsResponse> {
  try {
    const params = new URLSearchParams();
    if (airlineId) params.append("airlineId", airlineId);
    if (status) params.append("status", status);
    const qs = params.toString() ? `?${params.toString()}` : "";
    const res = await fetchWithCookie(`/api/flights/managed${qs}`);
    if (!res.ok) return { airline: null, flights: [] };
    const data = await res.json();
    return {
      airline: data.airline || null,
      flights: Array.isArray(data.flights)
        ? (data.flights as RawFlightDetail[]).map(mapBackendFlightDetail)
        : [],
    };
  } catch {
    return { airline: null, flights: [] };
  }
}

export async function fetchAllAirlinesServer(): Promise<AirlineRecord[]> {
  try {
    const res = await fetchWithCookie("/api/airlines");
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}
