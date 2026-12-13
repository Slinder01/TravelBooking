import type {
  Activity,
  BudgetEntry,
  BudgetSummary,
  Itinerary,
  ItineraryFlightSearch,
  ItineraryHotelSearch,
  ItinerarySummaryItem,
  ItineraryVisibility,
  LinkedBooking,
  Paginated,
  TransportCost,
} from "@/types/itineraries";
import { fetchWithSession } from "./session-refresh";

/** Browser-side calls. Requests go through the Next.js /api rewrite with the httpOnly auth cookie. */
export class ItineraryApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ItineraryApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const isForm = typeof FormData !== "undefined" && init?.body instanceof FormData;
  let res: Response;
  try {
    res = await fetchWithSession(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.body && !isForm ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ItineraryApiError(0, "We could not reach the server. Check your connection and try again.");
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const raw = payload?.message;
    const message =
      (Array.isArray(raw) ? raw.join(". ") : raw) ||
      (res.status === 401 ? "Please sign in to continue." : "Something went wrong. Please try again.");
    throw new ItineraryApiError(res.status, message);
  }
  return payload as T;
}

const json = (body: unknown) => JSON.stringify(body);

export const itinerariesApi = {
  list: (page = 1) =>
    request<Paginated<ItinerarySummaryItem>>(`/api/itineraries?page=${page}&limit=10`),
  get: (id: string) => request<Itinerary>(`/api/itineraries/${id}`),
  create: (body: { title: string; countries: string[]; startDate: string; visibility?: ItineraryVisibility }) =>
    request<Itinerary>("/api/itineraries", { method: "POST", body: json(body) }),
  update: (id: string, body: Partial<{ title: string; countries: string[]; startDate: string; visibility: ItineraryVisibility }>) =>
    request<Itinerary>(`/api/itineraries/${id}`, { method: "PATCH", body: json(body) }),
  remove: (id: string) => request<{ deleted: boolean }>(`/api/itineraries/${id}`, { method: "DELETE" }),
  clone: (id: string) => request<Itinerary>(`/api/itineraries/${id}/clone`, { method: "POST" }),

  addDay: (id: string, city: string, position?: number) =>
    request<Itinerary>(`/api/itineraries/${id}/days`, { method: "POST", body: json({ city, ...(position ? { position } : {}) }) }),
  updateDay: (id: string, dayId: string, city: string) =>
    request<Itinerary>(`/api/itineraries/${id}/days/${dayId}`, { method: "PATCH", body: json({ city }) }),
  removeDay: (id: string, dayId: string) =>
    request<Itinerary>(`/api/itineraries/${id}/days/${dayId}`, { method: "DELETE" }),
  reorderDays: (id: string, dayIds: string[]) =>
    request<Itinerary>(`/api/itineraries/${id}/days/reorder`, { method: "PATCH", body: json({ dayIds }) }),

  addActivity: (id: string, dayId: string, body: Omit<Activity, "_id" | "images">) =>
    request<Activity>(`/api/itineraries/${id}/days/${dayId}/activities`, { method: "POST", body: json(body) }),
  updateActivity: (activityId: string, body: Partial<Omit<Activity, "_id" | "images">>) =>
    request<Activity>(`/api/activities/${activityId}`, { method: "PATCH", body: json(body) }),
  removeActivity: (activityId: string) =>
    request<{ deleted: boolean }>(`/api/activities/${activityId}`, { method: "DELETE" }),
  addActivityImage: (activityId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Activity>(`/api/activities/${activityId}/images`, { method: "POST", body: form });
  },
  removeActivityImage: (activityId: string, imageId: string) =>
    request<{ deleted: boolean }>(`/api/activities/${activityId}/images/${imageId}`, { method: "DELETE" }),

  addBudget: (id: string, dayId: string, body: Omit<BudgetEntry, "_id">) =>
    request<BudgetEntry>(`/api/itineraries/${id}/days/${dayId}/budgets`, { method: "POST", body: json(body) }),
  updateBudget: (budgetId: string, body: Partial<Omit<BudgetEntry, "_id">>) =>
    request<BudgetEntry>(`/api/budgets/${budgetId}`, { method: "PATCH", body: json(body) }),
  removeBudget: (budgetId: string) =>
    request<{ deleted: boolean }>(`/api/budgets/${budgetId}`, { method: "DELETE" }),

  addTransport: (id: string, body: Omit<TransportCost, "_id">) =>
    request<TransportCost>(`/api/itineraries/${id}/transport-costs`, { method: "POST", body: json(body) }),
  updateTransport: (transportId: string, body: Partial<Omit<TransportCost, "_id">>) =>
    request<TransportCost>(`/api/transport-costs/${transportId}`, { method: "PATCH", body: json(body) }),
  removeTransport: (transportId: string) =>
    request<{ deleted: boolean }>(`/api/transport-costs/${transportId}`, { method: "DELETE" }),

  budgetSummary: (id: string, currency: string) =>
    request<BudgetSummary>(`/api/itineraries/${id}/budget-summary?currency=${encodeURIComponent(currency)}`),
  exportPdf: async (id: string, currency = "EGP"): Promise<{ blob: Blob; filename: string }> => {
    const query = currency ? `?currency=${encodeURIComponent(currency)}` : "";
    let res: Response;
    try {
      res = await fetchWithSession(`/api/itineraries/${id}/pdf${query}`, {
        headers: { Accept: "application/pdf" },
      });
    } catch {
      throw new ItineraryApiError(0, "We could not reach the server. Check your connection and try again.");
    }
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      const raw = payload?.message;
      const message =
        (Array.isArray(raw) ? raw.join(". ") : raw) ||
        (res.status === 401 ? "Please sign in to continue." : "Could not export itinerary PDF.");
      throw new ItineraryApiError(res.status, message);
    }
    const disposition = res.headers.get("content-disposition") ?? "";
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || "itinerary.pdf";
    const blob = await res.blob();
    return { blob, filename };
  },
  linkBooking: (
    id: string,
    body: { bookingType: "flight" | "hotel"; bookingId: string; dayId: string }
  ) => request<LinkedBooking>(`/api/itineraries/${id}/bookings`, { method: "POST", body: json(body) }),
  unlinkBooking: (id: string, linkId: string) =>
    request<{ deleted: boolean }>(`/api/itineraries/${id}/bookings/${linkId}`, { method: "DELETE" }),
  hotels: (id: string, guests?: number) =>
    request<ItineraryHotelSearch>(`/api/itineraries/${id}/hotels${guests ? `?guests=${guests}` : ""}`),
  flights: (id: string, passengers?: number) =>
    request<ItineraryFlightSearch>(`/api/itineraries/${id}/flights${passengers ? `?passengers=${passengers}` : ""}`),
};
