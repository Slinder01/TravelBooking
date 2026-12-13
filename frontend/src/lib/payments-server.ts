import type { FlightBookingRecord, PopulatedFlightSummary } from "@/types/flights";
import type { BookingPaymentHistory, BookingPolicies, BookingType, PaymentBookingSummary, PaymentRecord, RefundRecord } from "@/types/payments";
import { privateGet, type ServerResult } from "./backend-server";

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const shortDate = (value?: string) => {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : SHORT_DATE_FORMATTER.format(d);
};

const flightLine = (f: string | PopulatedFlightSummary | undefined) => {
  if (!f || typeof f === "string") return null;
  return `${f.flightNumber} · ${f.departureAirportIata} ${f.departureTimeLocal} → ${f.arrivalAirportIata} ${f.arrivalTimeLocal}${f.departureDateLocal ? ` · ${f.departureDateLocal}` : ""}`;
};

interface RawHotelBooking {
  _id: string;
  status: string;
  checkInDate?: string;
  checkOutDate?: string;
  hotelId?: string | { _id: string; name?: string; city?: string };
  roomId?: string | { _id: string; roomNumber?: string; type?: string };
  holdExpiresAt?: string;
  rooms?: { roomNumber: string; adults: number; children: number }[];
  totalPrice?: number;
  currency?: string;
  bookingReference?: string;
}

/** Loads the booking being paid for and turns it into a display summary (flight or hotel). */
export async function fetchBookingSummary(type: BookingType, id: string): Promise<ServerResult<PaymentBookingSummary>> {
  if (type === "flight") {
    const res = await privateGet<FlightBookingRecord>(`/api/flight-bookings/${encodeURIComponent(id)}`);
    if (!res.ok) return res;
    const b = res.data;
    const lines = [
      { label: "Outbound", value: flightLine(b.flightId) },
      { label: "Return", value: flightLine(b.returnFlightId) },
      { label: "Travelers", value: String(b.passengerCount) },
      { label: "Cabin", value: [b.cabinClass, b.returnCabinClass].filter(Boolean).join(" / ") },
      b.priceBreakdown?.extraBaggageKg ? { label: "Extra baggage", value: `${b.priceBreakdown.extraBaggageKg} kg` } : null,
    ].filter((l): l is { label: string; value: string } => Boolean(l?.value));
    return {
      ok: true,
      data: {
        type,
        id: b._id,
        status: b.status,
        title: "Flight booking",
        lines,
        total: b.priceBreakdown ? { amount: b.priceBreakdown.totalPrice, currency: b.priceBreakdown.currency || "EGP" } : undefined,
        holdExpiresAt: b.holdExpiresAt,
        reference: b.bookingReference,
      },
    };
  }

  const res = await privateGet<RawHotelBooking>(`/api/hotel-bookings/${encodeURIComponent(id)}`);
  if (!res.ok) return res;
  const b = res.data;
  const hotelName = typeof b.hotelId === "object" ? b.hotelId?.name : undefined;
  return {
    ok: true,
    data: {
      type,
      id: b._id,
      status: b.status,
      holdExpiresAt: b.holdExpiresAt,
      title: hotelName ? `Stay at ${hotelName}` : "Hotel reservation",
      lines: [
        ...(b.rooms ?? []).map(r => ({
          label: `Room ${r.roomNumber}`,
          value: `${r.adults} ${r.adults === 1 ? "adult" : "adults"} · ${r.children} ${r.children === 1 ? "child" : "children"}`,
        })),
        { label: "Check-in", value: shortDate(b.checkInDate) },
        { label: "Check-out", value: shortDate(b.checkOutDate) },
      ].filter((l) => l.value),
      total: typeof b.totalPrice === "number" ? { amount: b.totalPrice, currency: b.currency || "EGP" } : undefined,
      reference: b.bookingReference,
    },
  };
}

export const fetchBookingPolicies = (type: BookingType, id: string) =>
  privateGet<BookingPolicies>(`/api/bookings/${type}/${encodeURIComponent(id)}/policies`);

export const fetchPaymentHistory = (type: BookingType, id: string) =>
  privateGet<BookingPaymentHistory>(`/api/bookings/${type}/${encodeURIComponent(id)}/payments`);

export const fetchPayment = (id: string) => privateGet<PaymentRecord>(`/api/payments/${encodeURIComponent(id)}`);

export const fetchRefund = (id: string) => privateGet<RefundRecord>(`/api/refunds/${encodeURIComponent(id)}`);
