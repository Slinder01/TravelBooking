"use client";

import { BookingHistory, type BookingTabFilter } from "./booking-history";
import Link from "next/link";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { AirplaneIcon, ArrowRightIcon, UserIcon, UsersIcon } from "@/components/ui/icons";
import { formatTravelerSummary } from "@/lib/flight-search-persistence";
import { FlightBookingRecord, FlightBookingStatus, PopulatedFlightSummary } from "@/types/flights";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/components/providers/currency-provider";

function classifyBooking(booking: FlightBookingRecord): Exclude<BookingTabFilter, "ALL"> {
  if (booking.status === "COMPLETED") return "PAST";
  if (booking.status === "CANCELLED" || booking.status === "EXPIRED") {
    return "CANCELLED";
  }
  const outbound =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? (booking.flightId as PopulatedFlightSummary)
      : null;
  if (outbound?.departureTimeUtc) {
    const depMs = new Date(outbound.departureTimeUtc).getTime();
    if (Number.isFinite(depMs) && depMs <= Date.now()) {
      return "PAST";
    }
  } else if (outbound?.departureDateLocal) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (outbound.departureDateLocal < todayIso) {
      return "PAST";
    }
  }
  return "UPCOMING";
}

function StatusBadge({ status }: { status: FlightBookingStatus }) {
  const configs: Record<FlightBookingStatus, { label: string; className: string }> = {
    COMPLETED: { label: "Completed", className: "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)]" },
    CONFIRMED: { label: "Confirmed", className: "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]" },
    PENDING_PAYMENT: { label: "Payment Pending", className: "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]" },
    CANCELLED: { label: "Cancelled", className: "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]" },
    EXPIRED: { label: "Expired", className: "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]" },
  };
  const cfg = configs[status] || { label: status, className: "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)]" };
  return <span className={cn("px-3 py-1 rounded-full text-xs font-semibold border", cfg.className)}>{cfg.label}</span>;
}

function BookingCardHeader({
  outbound,
  cabinClass,
  bookingReference,
  status,
}: {
  outbound: PopulatedFlightSummary | null;
  cabinClass: string;
  bookingReference?: string;
  status: FlightBookingStatus;
}) {
  const airlineName = outbound?.airlineId?.name || "Premier Carrier";
  const airlineIata = outbound?.airlineId?.iataCode || outbound?.flightNumber?.slice(0, 2) || "VO";
  const airlineLogoUrl = outbound?.airlineId?.logoUrl;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--rule)]">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 flex-shrink-0">
          <AirlineLogo airlineName={airlineName} iataCode={airlineIata} logoUrl={airlineLogoUrl} className="w-full h-full" />
        </div>
        <div>
          <h3 className="font-bold text-sm text-[var(--ink)]">{airlineName}</h3>
          <span className="text-xs text-[var(--muted)]">
            Flight {outbound?.flightNumber || "---"} · {cabinClass}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {bookingReference && <span className="text-xs font-semibold text-[var(--muted)]">{bookingReference}</span>}
        <StatusBadge status={status} />
      </div>
    </div>
  );
}

function formatTimeHHmm(raw?: string): string {
  if (!raw) return "--:--";
  if (raw.includes("T")) return raw.split("T")[1].slice(0, 5);
  return raw.slice(0, 5);
}

function BookingRouteRow({ outbound, ret }: { outbound: PopulatedFlightSummary | null; ret: PopulatedFlightSummary | null }) {
  return (
    <>
      <div className="flex items-center justify-between text-xs sm:text-sm">
        <div>
          <span className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">{outbound?.departureAirportIata || "---"}</span>
          <p className="text-xs font-bold text-[var(--ink)] mt-0.5 tabular-nums">{formatTimeHHmm(outbound?.departureTimeLocal)}</p>
        </div>
        <div className="flex flex-col items-center px-4 flex-1">
          <AirplaneIcon className="w-4 h-4 text-[var(--ink)] rotate-90 mb-1" />
          <div className="w-full border-t border-dashed border-[var(--rule)]" />
          <span className="text-[11px] text-[var(--muted)] mt-1">
            {outbound?.departureDateLocal || "Scheduled"}
          </span>
        </div>
        <div className="text-right">
          <span className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">{outbound?.arrivalAirportIata || "---"}</span>
          <p className="text-xs font-bold text-[var(--ink)] mt-0.5 tabular-nums">{formatTimeHHmm(outbound?.arrivalTimeLocal)}</p>
        </div>
      </div>

      {ret && (
        <div className="pt-3 border-t border-dashed border-[var(--rule)] flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
          <span>Return: {ret.departureAirportIata} → {ret.arrivalAirportIata}</span>
          <span>{formatTimeHHmm(ret.departureTimeLocal)} – {formatTimeHHmm(ret.arrivalTimeLocal)}</span>
        </div>
      )}
    </>
  );
}

function BookingCardFooter({
  passengerCount,
  adultCount,
  childCount,
  infantCount,
  totalPrice,
  status,
  bookingId,
}: {
  passengerCount: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  totalPrice: number;
  status: FlightBookingStatus;
  bookingId: string;
}) {
  const { formatPrice } = useCurrency();
  const isHold = status === "PENDING_PAYMENT";
  const href = isHold ? `/flights/checkout/${bookingId}` : `/bookings/flights/${bookingId}`;
  const label = isHold ? "Complete Checkout" : status === "CONFIRMED" ? "View E-Ticket" : "View Details";
  const resolvedAdults = adultCount ?? passengerCount;
  const resolvedChildren = childCount ?? 0;
  const resolvedInfants = infantCount ?? 0;
  const totalTravelers = resolvedAdults + resolvedChildren + resolvedInfants;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--rule)]">
      <div className="flex items-center gap-4 text-xs text-[var(--muted)]">
        <div className="flex items-center gap-1.5">
          {totalTravelers === 1 ? (
            <UserIcon className="w-3.5 h-3.5" />
          ) : (
            <UsersIcon className="w-3.5 h-3.5" />
          )}
          <span>
            {formatTravelerSummary({
              adults: resolvedAdults,
              children: resolvedChildren,
              infants: resolvedInfants,
            })}
          </span>
        </div>
        <span>•</span>
        <div className="text-sm font-bold text-[var(--ink)]">{formatPrice(totalPrice)}</div>
      </div>
      <Link
        href={href}
        transitionTypes={["nav-forward"]}
        className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
      >
        <span>{label}</span>
        <ArrowRightIcon className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}

function BookingCard({ booking }: { booking: FlightBookingRecord }) {
  const outbound =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? (booking.flightId as PopulatedFlightSummary)
      : null;
  const ret =
    typeof booking.returnFlightId === "object" && booking.returnFlightId !== null
      ? (booking.returnFlightId as PopulatedFlightSummary)
      : null;

  return (
    <article className="border border-[var(--rule)] rounded-none rounded-br-[25px] p-5 sm:p-7 bg-white space-y-5 tabular-nums">
      <BookingCardHeader
        outbound={outbound}
        cabinClass={booking.cabinClass}
        bookingReference={booking.bookingReference}
        status={booking.status}
      />
      <BookingRouteRow outbound={outbound} ret={ret} />
      <BookingCardFooter
        passengerCount={booking.passengerCount}
        adultCount={booking.adultCount ?? booking.priceBreakdown.adultCount}
        childCount={booking.childCount ?? booking.priceBreakdown.childCount}
        infantCount={booking.infantCount ?? booking.priceBreakdown.infantCount}
        totalPrice={booking.priceBreakdown.totalPrice}
        status={booking.status}
        bookingId={booking._id}
      />
    </article>
  );
}

export function MyBookingsClient({ initialBookings }: { initialBookings: FlightBookingRecord[] }) {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">My Flight Bookings</h1>
        <p className="text-xs text-[var(--muted)] mt-1">
          Review reservations, download official e-tickets, or manage booking details.
        </p>
      </div>

      <BookingHistory items={initialBookings} classify={classifyBooking}>
        {(filtered) => filtered.length === 0 ? (
          <div className="border border-[var(--rule)] rounded-none rounded-br-[25px] p-12 text-center bg-white space-y-4">
            <p className="text-sm font-semibold text-[var(--ink)]">No reservations found for this view</p>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
              Book your next journey across premier global routes with guaranteed seat holds.
            </p>
            <Link
              href="/flights"
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
            >
              <span>Search Flights</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filtered.map((b) => (
              <BookingCard key={b._id} booking={b} />
            ))}
          </div>
        )}
      </BookingHistory>
    </div>
  );
}
