import type { VoyaSelectOption } from "@/components/hotels/hotel-search-popovers";
import { fetchWithSession } from "@/lib/session-refresh";

export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  registeredAt?: string;
};

export type AdminProvider = {
  _id?: string;
  id?: string;
  name?: string;
  title?: string;
  iataCode?: string;
  city?: string;
  country?: string;
  isActive?: boolean;
};

export type AdminTab =
  | "accounts"
  | "providers"
  | "moderators"
  | "bookings"
  | "analytics"
  | "activity"
  | "reports";

export type AdminAnalyticsProviderType = "all" | "airline" | "hotel";

export interface AdminAnalyticsFilters {
  from: string;
  to: string;
  providerType: AdminAnalyticsProviderType;
}

export interface AdminAnalyticsProviderRow {
  providerId: string;
  providerType: "airline" | "hotel";
  providerName: string;
  code?: string;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  grossRevenue: number;
  refundedAmount: number;
  netRevenue: number;
}

export interface AdminAnalyticsTimeSeriesPoint {
  date: string;
  bookings: number;
  grossRevenue: number;
  netRevenue: number;
}

export interface AdminAnalyticsResponse {
  period: { from: string; to: string };
  currency: "EGP";
  summary: {
    totalBookings: number;
    confirmedBookings: number;
    cancelledBookings: number;
    grossRevenue: number;
    refundedAmount: number;
    netRevenue: number;
  };
  byProvider: {
    items: AdminAnalyticsProviderRow[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  timeSeries: AdminAnalyticsTimeSeriesPoint[];
}

export interface AdminReportRow {
  _id: string;
  type: string;
  reason: string;
  preview: string;
}

export interface AdminBookingsState {
  hotelBookings: Record<string, unknown>[];
  flightBookings: Record<string, unknown>[];
  totals?: { hotel: number; flight: number };
}

export const ADMIN_TABS: { id: AdminTab; label: string }[] = [
  { id: "accounts", label: "Accounts" },
  { id: "providers", label: "Providers" },
  { id: "moderators", label: "Create Moderator" },
  { id: "bookings", label: "Bookings" },
  { id: "analytics", label: "Analytics" },
  { id: "reports", label: "Reports" },
  { id: "activity", label: "Audit Log" },
];

export const ROLE_FILTER_OPTIONS: VoyaSelectOption[] = [
  { value: "", label: "All roles" },
  { value: "REGISTERED_USER", label: "Travelers" },
  { value: "AIRLINE_MODERATOR", label: "Airline moderators" },
  { value: "HOTEL_MODERATOR", label: "Hotel moderators" },
  { value: "ADMINISTRATOR", label: "Administrators" },
];

export const STATUS_FILTER_OPTIONS: VoyaSelectOption[] = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "DEACTIVATED", label: "Deactivated" },
];

export const MOD_ROLE_OPTIONS: VoyaSelectOption[] = [
  {
    value: "AIRLINE_MODERATOR",
    label: "Airline Moderator",
    sublabel: "Manages an airline fleet",
  },
  {
    value: "HOTEL_MODERATOR",
    label: "Hotel Moderator",
    sublabel: "Manages a hotel property",
  },
];

const ROLE_LABELS: Record<string, string> = {
  REGISTERED_USER: "Traveler",
  AIRLINE_MODERATOR: "Airline Moderator",
  HOTEL_MODERATOR: "Hotel Moderator",
  ADMINISTRATOR: "Administrator",
};

export const roleName = (role: string) => ROLE_LABELS[role] || role;

const ADMIN_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function dateLabel(value?: string) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : ADMIN_DATE_FORMATTER.format(d);
}

export function humanizeAction(raw?: string): string {
  if (!raw) return "Administrative action";
  return raw
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export async function adminRequest<T = Record<string, unknown>>(
  path: string,
  method = "GET",
  body?: unknown
): Promise<T> {
  const response = await fetchWithSession(path, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new Error(
      Array.isArray(errPayload.message)
        ? errPayload.message.join(". ")
        : errPayload.message || "Request failed. Please try again."
    );
  }
  return (await response.json().catch(() => ({}))) as T;
}

export function extractProviderList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === "object") {
    const obj = res as { items?: T[]; data?: T[] };
    return obj.items || obj.data || [];
  }
  return [];
}

export function buildAccountsQuery(
  page: number,
  search: string,
  role: string,
  status: string
): string {
  const query = new URLSearchParams({
    page: String(page),
    limit: "10",
    ...(search ? { search } : {}),
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
  });
  return `/api/admin/accounts?${query}`;
}

export function buildBookingsQuery(
  bookingsPage: number,
  filters: { type: string; status: string; from: string; to: string }
): string {
  const params = new URLSearchParams({ page: String(bookingsPage), limit: "10" });
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return `/api/admin/bookings?${params}`;
}

export function getAnalyticsPresetRange(days: number): { from: string; to: string } {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const fromUtc = new Date(todayUtc.getTime() - Math.max(0, days - 1) * 86_400_000);
  return {
    from: fromUtc.toISOString().slice(0, 10),
    to: todayUtc.toISOString().slice(0, 10),
  };
}

export function buildAnalyticsQuery(
  page: number,
  filters: AdminAnalyticsFilters
): string {
  const params = new URLSearchParams({
    page: String(page),
    limit: "10",
    providerType: filters.providerType,
  });
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return `/api/admin/analytics?${params}`;
}
