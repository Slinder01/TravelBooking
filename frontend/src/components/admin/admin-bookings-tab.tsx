"use client";

import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import type { AdminBookingsState } from "@/lib/admin-api";
import { StatusBadge } from "./admin-shared";

const BOOKING_TYPE_OPTIONS: VoyaSelectOption[] = [
  { value: "", label: "All reservations" },
  { value: "flight", label: "Flights" },
  { value: "hotel", label: "Hotels" },
];

const BOOKING_STATUS_OPTIONS = [
  "Pending payment",
  "Confirmed",
  "Completed",
  "Cancelled",
  "Expired",
];

const BOOKING_STATUS_SELECT_OPTIONS: VoyaSelectOption[] = [
  { value: "", label: "All statuses" },
  ...BOOKING_STATUS_OPTIONS.map((label) => ({
    value: label.toUpperCase().replace(" ", "_"),
    label,
  })),
];

function FlightReservationsCard({
  rows,
  total,
}: {
  rows: Record<string, unknown>[];
  total: number;
}) {
  const { formatPrice } = useCurrency();

  return (
    <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <h2 className="text-xl font-bold text-[var(--ink)]">Flight Reservations</h2>
        <span className="text-xs text-[var(--muted)] tabular-nums">{total} total</span>
      </div>
      <div className="divide-y divide-[var(--rule)]">
        {rows.map((row) => {
          const ref = String(row.bookingReference || row._id || "");
          const rowKey = String(row._id || row.bookingReference || `${row.createdAt || "flt"}`);
          const st = String(row.status || "UNKNOWN");
          const breakdown = row.priceBreakdown as { totalPrice?: number } | undefined;
          const traveler = row.userId as { name?: string; email?: string } | null;
          const flight = row.flightId as {
            departureTimeUtc?: string;
            flightNumber?: string;
            airlineId?: { name?: string };
          } | null;
          const inbound = row.returnFlightId as { departureTimeUtc?: string } | null;
          const departure = flight?.departureTimeUtc?.slice(0, 10);
          const pax = Number(row.passengerCount || 1);
          return (
            <div key={rowKey} className="py-3.5 flex items-center justify-between gap-4 text-sm tabular-nums">
              <div className="min-w-0">
                <div className="font-bold text-[var(--ink)] truncate">{ref || "Reservation"}</div>
                <div className="text-xs text-[var(--muted)]">
                  {traveler?.name ?? traveler?.email} · {pax} {pax === 1 ? "traveler" : "travelers"}
                </div>
                <div className="text-xs text-[var(--muted)]">
                  {flight?.airlineId?.name} {flight?.flightNumber} · {departure}
                  {inbound?.departureTimeUtc && ` to ${inbound.departureTimeUtc.slice(0, 10)}`}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {typeof breakdown?.totalPrice === "number" && (
                  <span className="font-bold text-[var(--ink)]">{formatPrice(breakdown.totalPrice)}</span>
                )}
                <StatusBadge value={st} />
              </div>
            </div>
          );
        })}
        {!rows.length && (
          <p className="py-8 text-center text-sm text-[var(--muted)]">
            No flight reservations on this page.
          </p>
        )}
      </div>
    </div>
  );
}

function HotelReservationsCard({
  rows,
  total,
}: {
  rows: Record<string, unknown>[];
  total: number;
}) {
  const { formatPrice } = useCurrency();

  return (
    <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <h2 className="text-xl font-bold text-[var(--ink)]">Hotel Reservations</h2>
        <span className="text-xs text-[var(--muted)] tabular-nums">{total} total</span>
      </div>
      <div className="divide-y divide-[var(--rule)]">
        {rows.map((row) => {
          const idStr = String(row._id || row.bookingReference || row.createdAt || "htl");
          const traveler = row.userId as { name?: string; email?: string } | null;
          const hotelObj = row.hotelId as { name?: string } | string | undefined;
          const label =
            typeof hotelObj === "object" && hotelObj?.name
              ? hotelObj.name
              : `Reservation #${idStr.slice(-6).toUpperCase()}`;
          const st = String(row.status || "UNKNOWN").toUpperCase();
          return (
            <div key={idStr} className="py-3.5 flex items-center justify-between gap-4 text-sm tabular-nums">
              <div className="min-w-0">
                <div className="font-bold text-[var(--ink)] truncate">{label}</div>
                <div className="text-xs text-[var(--muted)]">
                  {String(row.bookingReference ?? idStr)} · {traveler?.name ?? traveler?.email}
                </div>
                <div className="text-xs text-[var(--muted)]">
                  {String(row.checkInDate ?? "").slice(0, 10)} to{" "}
                  {String(row.checkOutDate ?? "").slice(0, 10)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3">
                {typeof row.totalPrice === "number" && <strong>{formatPrice(row.totalPrice)}</strong>}
                <StatusBadge value={st} />
              </div>
            </div>
          );
        })}
        {!rows.length && (
          <p className="py-8 text-center text-sm text-[var(--muted)]">
            No hotel reservations on this page.
          </p>
        )}
      </div>
    </div>
  );
}

export function AdminBookingsTab({
  filters,
  bookings,
  bookingsPage,
  onChangeFilter,
  onPageChange,
}: {
  filters: { type: string; status: string; from: string; to: string };
  bookings: AdminBookingsState | null;
  bookingsPage: number;
  onChangeFilter: (key: "type" | "status" | "from" | "to", value: string) => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <section className="space-y-6">
      <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="block text-xs font-medium text-[var(--muted)] mb-1.5">
            Booking type
          </span>
          <HotelSelectDropdown
            ariaLabel="Booking type"
            value={filters.type}
            options={BOOKING_TYPE_OPTIONS}
            onChange={(value) => onChangeFilter("type", value)}
          />
        </div>
        <div>
          <span className="block text-xs font-medium text-[var(--muted)] mb-1.5">
            Reservation status
          </span>
          <HotelSelectDropdown
            ariaLabel="Reservation status"
            value={filters.status}
            options={BOOKING_STATUS_SELECT_OPTIONS}
            onChange={(value) => onChangeFilter("status", value)}
          />
        </div>
        <div>
          <label
            htmlFor="admin-bookings-from"
            className="block text-xs font-medium text-[var(--muted)] mb-1.5"
          >
            Travel from (UTC)
          </label>
          <EditorialDatePicker
            id="admin-bookings-from"
            allowPastDates
            clearable
            label="From"
            placeholder="Any start date"
            value={filters.from}
            onChange={(value) => onChangeFilter("from", value)}
          />
        </div>
        <div>
          <label
            htmlFor="admin-bookings-to"
            className="block text-xs font-medium text-[var(--muted)] mb-1.5"
          >
            Travel through (UTC)
          </label>
          <EditorialDatePicker
            id="admin-bookings-to"
            allowPastDates
            clearable
            label="To"
            placeholder="Any end date"
            value={filters.to}
            minDate={filters.from || undefined}
            onChange={(value) => onChangeFilter("to", value)}
          />
        </div>
      </div>

      <div className={filters.type ? "" : "grid lg:grid-cols-2 gap-8"}>
        {filters.type !== "hotel" && (
          <FlightReservationsCard
            rows={bookings?.flightBookings ?? []}
            total={bookings?.totals?.flight ?? 0}
          />
        )}
        {filters.type !== "flight" && (
          <HotelReservationsCard
            rows={bookings?.hotelBookings ?? []}
            total={bookings?.totals?.hotel ?? 0}
          />
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
        <span>Page {bookingsPage}</span>
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={bookingsPage <= 1}
            onClick={() => onPageChange(Math.max(1, bookingsPage - 1))}
            className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] font-semibold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={
              bookingsPage * 10 >=
              Math.max(bookings?.totals?.flight ?? 0, bookings?.totals?.hotel ?? 0)
            }
            onClick={() => onPageChange(bookingsPage + 1)}
            className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] font-semibold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
