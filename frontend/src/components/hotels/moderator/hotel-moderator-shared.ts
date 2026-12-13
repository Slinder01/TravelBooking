import { format, parseISO } from "date-fns";
import type { HotelItem } from "@/types/hotels";

export type StudioTab =
  | "profile"
  | "rooms"
  | "availability"
  | "reservations"
  | "reviews";

export const EMPTY_HOTELS: HotelItem[] = [];

export const STUDIO_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: "profile", label: "Profile & Policies" },
  { id: "rooms", label: "Rooms" },
  { id: "availability", label: "Availability & Blocks" },
  { id: "reservations", label: "Reservations" },
  { id: "reviews", label: "Reviews" },
];

export const AVAILABILITY_PAGE_SIZE = 12;
export const REVIEWS_PAGE_SIZE = 10;

export interface CancellationTierRow {
  id: string;
  daysBeforeCheckIn: number;
  refundPercentage: number;
}

export function parseGuardedNumber(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (trimmed === "") return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatShortIsoDate(iso?: string): string {
  if (!iso) return "—";
  try {
    const parsed = parseISO(iso);
    if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
    return format(parsed, "d MMM yyyy");
  } catch {
    return iso.slice(0, 10);
  }
}

export function reservationStatusTone(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized === "CONFIRMED" || normalized === "COMPLETED") {
    return "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]";
  }
  if (normalized === "PENDING_PAYMENT" || normalized === "HELD") {
    return "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--status-hold)]";
  }
  if (normalized === "CANCELLED" || normalized === "EXPIRED") {
    return "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]";
  }
  return "border-[var(--rule)] bg-white text-[var(--muted)]";
}

export function formatStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
