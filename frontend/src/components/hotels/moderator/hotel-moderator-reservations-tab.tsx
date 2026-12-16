"use client";

import { differenceInCalendarDays, parseISO } from "date-fns";
import { ArrowRightIcon, BedIcon, CalendarIcon } from "@/components/ui/icons";
import { useCurrency } from "@/components/providers/currency-provider";
import type { HotelReservationRecord } from "@/lib/hotel-moderator";
import type { HotelRoom } from "@/types/hotels";
import {
  formatShortIsoDate,
  formatStatusLabel,
  reservationStatusTone,
} from "./hotel-moderator-shared";

const RESERVATION_FILTERS = [
  ["all", "All"],
  ["CONFIRMED", "Confirmed"],
  ["COMPLETED", "Completed"],
  ["CANCELLED", "Cancelled"],
  ["EXPIRED", "Expired"],
] as const;

export function HotelModeratorReservationsTab({
  totalCount,
  filteredReservations,
  reservationFilter,
  onFilterChange,
  roomById,
}: {
  totalCount: number;
  filteredReservations: HotelReservationRecord[];
  reservationFilter: string;
  onFilterChange: (filter: string) => void;
  roomById: Map<string, HotelRoom>;
}) {
  const { formatPrice } = useCurrency();

  return (
    <section className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] overflow-hidden">
      <div className="p-6 border-b border-[var(--rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
            Guest Reservations
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
            {filteredReservations.length} of {totalCount} reservations shown
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 border border-[var(--rule)] bg-white p-1 rounded-full">
          {RESERVATION_FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onFilterChange(key)}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                reservationFilter === key
                  ? "bg-[var(--ink)] text-white"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filteredReservations.length === 0 ? (
        <div className="p-12 text-center space-y-2">
          <CalendarIcon className="w-8 h-8 text-[var(--muted)] mx-auto" />
          <p className="text-base font-bold text-[var(--ink)]">No reservations in this view</p>
          <p className="text-sm text-[var(--muted)]">
            Try switching the status filter or selecting another property.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[var(--rule)] bg-[var(--panel-gray)]/40 text-left text-xs font-semibold text-[var(--muted)]">
                <th className="py-3.5 px-6">Room</th>
                <th className="py-3.5 px-4">Stay Dates</th>
                <th className="py-3.5 px-4">Nights</th>
                <th className="py-3.5 px-4">Total</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-6 text-right">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {filteredReservations.map((res) => {
                const rm = res.roomId ? roomById.get(String(res.roomId)) : undefined;
                const roomLabel = res.rooms?.length
                  ? res.rooms
                      .map((item) => {
                        const matched = item.roomId
                          ? roomById.get(String(item.roomId))
                          : undefined;
                        const num = item.roomNumber ?? matched?.roomNumber ?? "";
                        const type = matched?.type ?? matched?.roomType ?? matched?.name;
                        return type ? `Room ${num} · ${type}` : `Room ${num}`.trim();
                      })
                      .join(", ")
                  : rm
                    ? `Room ${rm.roomNumber ?? ""} · ${rm.type ?? rm.roomType ?? rm.name ?? ""}`
                    : "Assigned room";
                const nights =
                  res.checkInDate && res.checkOutDate
                    ? Math.max(
                        1,
                        differenceInCalendarDays(
                          parseISO(res.checkOutDate),
                          parseISO(res.checkInDate)
                        )
                      )
                    : null;
                const estimatedTotal =
                  typeof res.totalPrice === "number"
                    ? res.totalPrice
                    : rm && nights
                      ? rm.pricePerNight * nights
                      : null;

                return (
                  <tr key={res._id} className="hover:bg-[var(--panel-gray)]/25 transition-colors">
                    <td className="py-4 px-6 font-semibold text-[var(--ink)]">
                      <div className="flex items-center gap-2">
                        <BedIcon className="w-4 h-4 text-[var(--muted)] shrink-0" />
                        <span>{roomLabel}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-[var(--ink)]">
                      <span className="inline-flex items-center gap-2">
                        <span>{formatShortIsoDate(res.checkInDate)}</span>
                        <ArrowRightIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                        <span>{formatShortIsoDate(res.checkOutDate)}</span>
                      </span>
                    </td>
                    <td className="py-4 px-4 text-[var(--muted)]">
                      {nights ? `${nights} ${nights === 1 ? "night" : "nights"}` : "—"}
                    </td>
                    <td className="py-4 px-4 font-semibold text-[var(--ink)]">
                      {estimatedTotal !== null ? formatPrice(estimatedTotal) : "—"}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${reservationStatusTone(
                          res.status
                        )}`}
                      >
                        {formatStatusLabel(res.status)}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right text-xs font-mono text-[var(--muted)]">
                      {res.bookingReference ?? `#${res._id.slice(-8).toUpperCase()}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
