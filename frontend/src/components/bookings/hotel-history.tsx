"use client";

import Link from "next/link";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import { useCurrency } from "@/components/providers/currency-provider";
import type { HotelBookingRecord } from "@/types/bookings";
import { BookingHistory, type BookingTabFilter } from "./booking-history";

function classify(booking: HotelBookingRecord): Exclude<BookingTabFilter, "ALL"> {
  const status = booking.status.toUpperCase();
  if (status === "CANCELLED" || status === "EXPIRED") return "CANCELLED";
  return status === "COMPLETED" || Date.parse(booking.checkOutDate) <= Date.now() ? "PAST" : "UPCOMING";
}

export function HotelHistory({ bookings }: { bookings: HotelBookingRecord[] }) {
  const { formatPrice } = useCurrency();
  return (
    <BookingHistory items={bookings} classify={classify}>
      {(page) => page.length === 0 ? (
        <p className="py-10 text-center text-[var(--muted)]">No reservations in this category.</p>
      ) : (
        <div className="space-y-4">
          {page.map((booking) => {
            const hotelLabel =
              typeof booking.hotelId === "object" && booking.hotelId?.name
                ? booking.hotelId.name
                : "Hotel reservation";
            return (
              <article
                key={booking._id}
                className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white p-6 rounded-none rounded-br-[25px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 tabular-nums transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold text-[var(--ink)]">{hotelLabel}</h2>
                    <span className="px-2.5 py-0.5 rounded-full border border-[var(--rule)] bg-[var(--panel-gray)] text-xs font-semibold text-[var(--ink)]">
                      {booking.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)]">Ref #{booking.bookingReference ?? booking._id}</p>
                  <p className="text-sm font-medium text-[var(--ink)]">
                    {new Date(booking.checkInDate).toLocaleDateString("en-GB", { timeZone: "UTC" })} →{" "}
                    {new Date(booking.checkOutDate).toLocaleDateString("en-GB", { timeZone: "UTC" })}
                  </p>
                  <p className="text-sm text-[var(--muted)]">
                    {booking.rooms?.length || 1} {booking.rooms?.length === 1 || !booking.rooms?.length ? "room" : "rooms"}
                    {booking.guests && ` · ${booking.guests} ${booking.guests === 1 ? "guest" : "guests"}`}
                    {booking.totalPrice != null && ` · ${formatPrice(booking.totalPrice, booking.currency ?? "EGP")}`}
                  </p>
                </div>

                <Link
                  href={`/hotel-bookings/${booking._id}`}
                  className="h-10 px-5 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold inline-flex items-center gap-2 self-start sm:self-center transition-colors"
                >
                  <span>View Details</span>
                  <ArrowUpRightIcon className="w-4 h-4 text-white" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </BookingHistory>
  );
}
