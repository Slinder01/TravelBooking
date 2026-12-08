"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { ETicketCard } from "@/components/flights/e-ticket-card";
import { CancelBookingDialog } from "@/components/bookings/cancel-booking-dialog";
import { cancelFlightBooking } from "@/lib/flight-bookings-api";
import { ETicketPayload, FlightBookingRecord, FlightBookingStatus, PopulatedFlightSummary } from "@/types/flights";
import { cn, formatCurrency } from "@/lib/utils";

interface BookingDetailClientProps {
  initialBooking: FlightBookingRecord;
  initialETicket?: ETicketPayload | null;
}

function DetailStatusBadge({ status }: { status: FlightBookingStatus }) {
  const configs: Record<FlightBookingStatus, { label: string; className: string }> = {
    CONFIRMED: { label: "Confirmed & Issued", className: "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]" },
    PENDING_PAYMENT: { label: "Payment Pending", className: "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]" },
    HELD: { label: "Seat Held", className: "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]" },
    CANCELLED: { label: "Cancelled", className: "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]" },
    EXPIRED: { label: "Expired", className: "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]" },
  };
  const cfg = configs[status] || { label: status, className: "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)]" };
  return <span className={cn("px-3.5 py-1 rounded-full text-xs font-semibold border", cfg.className)}>{cfg.label}</span>;
}

function formatTimeHHmm(raw?: string): string {
  if (!raw) return "--:--";
  if (raw.includes("T")) return raw.split("T")[1].slice(0, 5);
  return raw.slice(0, 5);
}

function extractDateLocal(dateLocal?: string, timeLocal?: string): string {
  if (dateLocal) return dateLocal;
  if (timeLocal && timeLocal.includes("T")) return timeLocal.split("T")[0];
  return "Scheduled";
}

function ConfirmedView({
  eTicket,
  onOpenCancel,
}: {
  eTicket: ETicketPayload;
  onOpenCancel: () => void;
}) {
  return (
    <div className="space-y-6">
      <ETicketCard
        bookingReference={eTicket.bookingReference}
        eTicketCode={eTicket.eTicketCode}
        passengers={eTicket.passengers}
        flightNumber={eTicket.outboundFlight.flightNumber}
        airlineName={eTicket.outboundFlight.airlineId?.name || "Premier Carrier"}
        airlineLogoUrl={eTicket.outboundFlight.airlineId?.logoUrl}
        originIata={eTicket.outboundFlight.departureAirportIata}
        originCity=""
        destinationIata={eTicket.outboundFlight.arrivalAirportIata}
        destinationCity=""
        departureDate={extractDateLocal(
          eTicket.outboundFlight.departureDateLocal,
          eTicket.outboundFlight.departureTimeLocal
        )}
        departureTime={formatTimeHHmm(eTicket.outboundFlight.departureTimeLocal)}
        arrivalTime={formatTimeHHmm(eTicket.outboundFlight.arrivalTimeLocal)}
        cabinClass={eTicket.cabinClass}
        baggageAllowance={eTicket.baggageAllowance}
        returnFlight={
          eTicket.returnFlight
            ? {
                flightNumber: eTicket.returnFlight.flightNumber,
                airlineName: eTicket.returnFlight.airlineId?.name,
                airlineLogoUrl: eTicket.returnFlight.airlineId?.logoUrl,
                originIata: eTicket.returnFlight.departureAirportIata,
                originCity: "",
                destinationIata: eTicket.returnFlight.arrivalAirportIata,
                destinationCity: "",
                departureDate: extractDateLocal(
                  eTicket.returnFlight.departureDateLocal,
                  eTicket.returnFlight.departureTimeLocal
                ),
                departureTime: formatTimeHHmm(eTicket.returnFlight.departureTimeLocal),
                arrivalTime: formatTimeHHmm(eTicket.returnFlight.arrivalTimeLocal),
                cabinClass: eTicket.returnCabinClass || undefined,
              }
            : null
        }
      />

      <div className="max-w-2xl mx-auto p-4 bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] flex items-center justify-between gap-4 print:hidden">
        <div>
          <div className="text-xs font-bold text-[var(--ink)]">Need to cancel this booking?</div>
          <div className="text-[11px] text-[var(--muted)]">Refunds are computed automatically from carrier cancellation terms.</div>
        </div>
        <button
          type="button"
          onClick={onOpenCancel}
          className="px-4 py-2 border border-[var(--status-alert)] text-[var(--status-alert)] text-xs font-semibold rounded-full hover:bg-[var(--status-alert-bg)] cursor-pointer"
        >
          Cancel Reservation
        </button>
      </div>
    </div>
  );
}

function HeldView({
  booking,
  outboundFlightNumber,
  onOpenCancel,
}: {
  booking: FlightBookingRecord;
  outboundFlightNumber?: string;
  onOpenCancel: () => void;
}) {
  return (
    <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white text-center space-y-5">
      <ShieldCheckIcon className="w-10 h-10 text-[var(--terracotta)] mx-auto" />
      <div>
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {booking.status === "HELD" ? "Active Seat Hold" : "Payment Pending"}
        </h2>
        <p className="text-xs text-[var(--muted)] mt-1">
          Your seats on Flight {outboundFlightNumber || "Scheduled"} are held. Complete checkout to issue e-tickets.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link
          href={`/flights/checkout/${booking._id}`}
          transitionTypes={["nav-forward"]}
          className="px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
        >
          Continue to Checkout
        </Link>
        <button
          type="button"
          onClick={onOpenCancel}
          className="px-6 py-3 border border-[var(--rule)] text-xs font-semibold text-[var(--status-alert)] rounded-full hover:bg-[var(--status-alert-bg)] cursor-pointer"
        >
          Release Seat Hold
        </button>
      </div>
    </div>
  );
}

function CancelledView({ booking }: { booking: FlightBookingRecord }) {
  const cancelledTime = booking.cancelledAt ? booking.cancelledAt.replace("T", " ").slice(0, 19) : "";
  return (
    <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white space-y-4">
      <h2 className="text-lg font-bold text-[var(--status-alert)]">Reservation Cancelled</h2>
      <div className="p-4 bg-[var(--panel-gray)] text-xs space-y-2 text-[var(--ink)]">
        <div className="flex justify-between"><span>Status:</span><span className="font-bold">Cancelled</span></div>
        {cancelledTime && <div className="flex justify-between"><span>Cancelled At:</span><span>{cancelledTime}</span></div>}
        {booking.cancellationReason && <div className="flex justify-between"><span>Reason:</span><span>{booking.cancellationReason}</span></div>}
        <div className="flex justify-between border-t border-[var(--rule)] pt-2 text-sm font-bold">
          <span>Calculated Refund:</span>
          <span className="text-[var(--status-confirmed)]">{formatCurrency(booking.refundAmount || 0)}</span>
        </div>
      </div>
    </div>
  );
}

export function BookingDetailClient({ initialBooking, initialETicket }: BookingDetailClientProps) {
  const router = useRouter();
  const [booking, setBooking] = useState<FlightBookingRecord>(initialBooking);
  const [eTicket] = useState<ETicketPayload | null | undefined>(initialETicket);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | undefined>();

  const outbound =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? (booking.flightId as PopulatedFlightSummary)
      : null;

  const handleCancelConfirm = async (reason?: string) => {
    try {
      setIsCancelling(true);
      setCancelError(undefined);
      const res = await cancelFlightBooking(booking._id, reason);
      const cancelledBooking = res.booking ?? (res as unknown as FlightBookingRecord);
      setBooking((prev) => ({
        ...cancelledBooking,
        refundAmount: cancelledBooking.refundAmount ?? res.refundAmount,
        flightId:
          typeof cancelledBooking.flightId === "object" && cancelledBooking.flightId !== null
            ? cancelledBooking.flightId
            : prev.flightId,
        returnFlightId:
          typeof cancelledBooking.returnFlightId === "object" && cancelledBooking.returnFlightId !== null
            ? cancelledBooking.returnFlightId
            : prev.returnFlightId,
      }));
      setIsCancelOpen(false);
      toast.success("Reservation cancelled. Policy refund calculated.");
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to cancel booking";
      setCancelError(msg);
      toast.error(msg);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 space-y-8 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--rule)] print:hidden">
        <Link
          href="/bookings/flights"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Back to All Bookings</span>
        </Link>
        <div className="flex items-center gap-3">
          {booking.bookingReference && <span className="text-xs font-bold text-[var(--ink)]">{booking.bookingReference}</span>}
          <DetailStatusBadge status={booking.status} />
        </div>
      </div>

      {booking.status === "CONFIRMED" && eTicket && (
        <ConfirmedView eTicket={eTicket} onOpenCancel={() => setIsCancelOpen(true)} />
      )}

      {booking.status === "CONFIRMED" && !eTicket && (
        <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[var(--ink)]">Confirmed Reservation</h2>
            <p className="text-xs text-[var(--muted)]">
              Booking reference {booking.bookingReference || booking._id} is confirmed for{" "}
              {formatCurrency(booking.priceBreakdown.totalPrice)}.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--rule)]">
            <button
              type="button"
              onClick={() => router.refresh()}
              className="px-5 py-2 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] cursor-pointer"
            >
              Reload E-Ticket
            </button>
            <button
              type="button"
              onClick={() => setIsCancelOpen(true)}
              className="px-5 py-2 border border-[var(--status-alert)] text-[var(--status-alert)] text-xs font-semibold rounded-full hover:bg-[var(--status-alert-bg)] cursor-pointer"
            >
              Cancel Reservation
            </button>
          </div>
        </div>
      )}

      {(booking.status === "HELD" || booking.status === "PENDING_PAYMENT") && (
        <HeldView
          booking={booking}
          outboundFlightNumber={outbound?.flightNumber}
          onOpenCancel={() => setIsCancelOpen(true)}
        />
      )}

      {booking.status === "CANCELLED" && <CancelledView booking={booking} />}

      {booking.status === "EXPIRED" && (
        <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white text-center space-y-4">
          <h2 className="text-lg font-bold text-[var(--status-alert)]">Seat Hold Expired</h2>
          <p className="text-xs text-[var(--muted)]">This reservation was not completed within the 15-minute window.</p>
          <Link href="/flights" className="inline-block px-8 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)]">
            Search Flights
          </Link>
        </div>
      )}

      <CancelBookingDialog
        isOpen={isCancelOpen}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={handleCancelConfirm}
        policySnapshot={booking.policySnapshot}
        isCancelling={isCancelling}
        error={cancelError}
      />
    </div>
  );
}
