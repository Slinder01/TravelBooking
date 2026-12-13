import { mapBackendFlightDetail, RawFlightDetail } from "@/lib/flights";
import {
  AirlineRecord,
  BaggagePolicy,
  CancellationPolicy,
  CreateCabinInput,
  CreateFlightPayload,
  FlightBookingRecord,
  FlightDetail,
  FlightManifestResponse,
  ManagedFlightsResponse,
  UpdateCabinInput,
  UpdateFlightSchedulePayload,
} from "@/types/flights";

export interface UpdateAirlinePayload {
  name?: string;
  country?: string;
  contactEmail?: string;
  website?: string;
  logoUrl?: string;
  iataCode?: string;
  isActive?: boolean;
}

export interface CreateAirlinePayload {
  name: string;
  iataCode: string;
  country: string;
  contactEmail?: string;
  website?: string;
  logoUrl?: string;
}

export async function fetchManagedFlightsClient(
  airlineId?: string,
  status?: string
): Promise<ManagedFlightsResponse> {
  const params = new URLSearchParams();
  if (airlineId) params.append("airlineId", airlineId);
  if (status) params.append("status", status);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`/api/flights/managed${qs}`, {
    headers: { Accept: "application/json" },
    credentials: "include",
  });
  if (!res.ok) return { airline: null, flights: [] };
  const data = await res.json();
  return {
    airline: data.airline || null,
    flights: Array.isArray(data.flights)
      ? (data.flights as RawFlightDetail[]).map(mapBackendFlightDetail)
      : [],
  };
}

async function sendJsonRequest<T>(
  path: string,
  method: string,
  body?: unknown
): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    const res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "include",
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      const msg = Array.isArray(errData?.message) ? errData.message[0] : errData?.message;
      return { success: false, error: msg || `HTTP ${res.status}` };
    }
    const data = await res.json().catch(() => null);
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export async function updateAirlineProfile(
  id: string,
  payload: UpdateAirlinePayload,
  isModerator: boolean
): Promise<{ success: boolean; airline?: AirlineRecord; error?: string }> {
  const body: Record<string, unknown> = { ...payload };
  if (isModerator) {
    delete body.isActive;
  }
  const result = await sendJsonRequest<AirlineRecord>(`/api/airlines/${id}`, "PATCH", body);
  return { success: result.success, airline: result.data, error: result.error };
}

export async function uploadAirlineLogo(
  id: string,
  file: File
): Promise<{ success: boolean; airline?: AirlineRecord; error?: string }> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`/api/airlines/${id}/logo`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      const msg = Array.isArray(errData?.message) ? errData.message[0] : errData?.message;
      return {
        success: false,
        error:
          res.status === 413
            ? "Logo image exceeds the 5 MB maximum file size"
            : msg || `HTTP ${res.status}`,
      };
    }
    const data = (await res.json().catch(() => null)) as AirlineRecord | null;
    return { success: true, airline: data ?? undefined };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Upload failed" };
  }
}

export async function updateBaggagePolicy(
  id: string,
  policy: BaggagePolicy
): Promise<{ success: boolean; airline?: AirlineRecord; error?: string }> {
  const result = await sendJsonRequest<AirlineRecord>(`/api/airlines/${id}/baggage-policy`, "PUT", policy);
  return { success: result.success, airline: result.data, error: result.error };
}

export async function updateCancellationPolicy(
  id: string,
  policy: CancellationPolicy
): Promise<{ success: boolean; airline?: AirlineRecord; error?: string }> {
  const result = await sendJsonRequest<AirlineRecord>(`/api/airlines/${id}/cancellation-policy`, "PUT", policy);
  return { success: result.success, airline: result.data, error: result.error };
}

export async function createAirline(
  payload: CreateAirlinePayload
): Promise<{ success: boolean; airline?: AirlineRecord; error?: string }> {
  const result = await sendJsonRequest<AirlineRecord>("/api/airlines", "POST", payload);
  return { success: result.success, airline: result.data, error: result.error };
}

export async function createFlight(
  payload: CreateFlightPayload
): Promise<{ success: boolean; flight?: FlightDetail; error?: string }> {
  const result = await sendJsonRequest<RawFlightDetail>("/api/flights", "POST", payload);
  return {
    success: result.success,
    flight: result.data ? mapBackendFlightDetail(result.data) : undefined,
    error: result.error,
  };
}

export async function updateFlightSchedule(id: string, payload: UpdateFlightSchedulePayload) {
  const result = await sendJsonRequest<RawFlightDetail>(`/api/flights/${id}`, "PATCH", payload);
  return {
    success: result.success,
    flight: result.data ? mapBackendFlightDetail(result.data) : undefined,
    error: result.error,
  };
}

export async function cancelFlight(id: string) {
  const result = await sendJsonRequest<RawFlightDetail>(`/api/flights/${id}/cancel`, "POST", {});
  return {
    success: result.success,
    flight: result.data ? mapBackendFlightDetail(result.data) : undefined,
    error: result.error,
  };
}

export async function addFlightCabin(id: string, cabin: CreateCabinInput) {
  const result = await sendJsonRequest<RawFlightDetail>(`/api/flights/${id}/cabins`, "POST", cabin);
  return {
    success: result.success,
    flight: result.data ? mapBackendFlightDetail(result.data) : undefined,
    error: result.error,
  };
}

export async function updateFlightCabin(id: string, cabinClass: string, payload: UpdateCabinInput) {
  const result = await sendJsonRequest<RawFlightDetail>(
    `/api/flights/${id}/cabins/${encodeURIComponent(cabinClass)}`,
    "PATCH",
    payload
  );
  return {
    success: result.success,
    flight: result.data ? mapBackendFlightDetail(result.data) : undefined,
    error: result.error,
  };
}

export async function fetchFlightBookings(id: string) {
  const result = await sendJsonRequest<FlightBookingRecord[]>(`/api/flights/${id}/bookings`, "GET");
  return { success: result.success, bookings: result.data || [], error: result.error };
}

export async function fetchManifestJson(id: string) {
  const result = await sendJsonRequest<FlightManifestResponse>(`/api/flights/${id}/passengers/export?format=json`, "GET");
  return { success: result.success, manifest: result.data, error: result.error };
}

export async function downloadManifestCsv(flightId: string, defaultFilename?: string): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/flights/${flightId}/passengers/export?format=csv`, {
      headers: { Accept: "text/csv" },
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
      return { success: false, error: err.message || `HTTP ${res.status}` };
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = defaultFilename || `manifest-${flightId}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Download failed" };
  }
}
