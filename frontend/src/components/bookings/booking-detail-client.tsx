"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { ArrowLeftIcon, CalendarIcon, CloseIcon, RestartIcon, SeatIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { CopyButton, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { ETicketCard } from "@/components/flights/e-ticket-card";
import { CancelBookingDialog } from "@/components/bookings/cancel-booking-dialog";
import { ChangeFlightDialog } from "@/components/bookings/change-flight-dialog";
import { SeatMapPicker } from "@/components/bookings/seat-map-picker";
import { cancelFlightBooking, fetchFlightBookingById, fetchFlightETicket, releaseFlightHold } from "@/lib/flight-bookings-api";
import { ETicketPayload, FlightBookingRecord, FlightBookingStatus, PopulatedFlightSummary } from "@/types/flights";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/components/providers/currency-provider";

interface BookingDetailClientProps {
  initialBooking: FlightBookingRecord;
  initialETicket?: ETicketPayload | null;
}

function DetailStatusBadge({ status }: { status: FlightBookingStatus }) {
  const configs: Record<FlightBookingStatus, { label: string; className: string }> = {
    COMPLETED: { label: "Completed", className: "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)]" },
    CONFIRMED: { label: "Confirmed & Issued", className: "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]" },
    PENDING_PAYMENT: { label: "Payment Pending", className: "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]" },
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

function extractAirportCity(
  airportRef?: { name?: string; city?: string; country?: string } | string
): string {
  if (airportRef && typeof airportRef === "object") {
    return airportRef.city || airportRef.name || "";
  }
  return "";
}

function ConfirmedView({
  eTicket,
  canChangeSeats,
  canChangeFlight,
  hasPendingChange,
  onOpenSeats,
  onOpenChangeFlight,
  onOpenCancel,
}: {
  eTicket: ETicketPayload;
  canChangeSeats: boolean;
  canChangeFlight: boolean;
  hasPendingChange: boolean;
  onOpenSeats: () => void;
  onOpenChangeFlight: () => void;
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
        originCity={extractAirportCity(eTicket.outboundFlight.departureAirportId)}
        destinationIata={eTicket.outboundFlight.arrivalAirportIata}
        destinationCity={extractAirportCity(eTicket.outboundFlight.arrivalAirportId)}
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
                originCity: extractAirportCity(eTicket.returnFlight.departureAirportId),
                destinationIata: eTicket.returnFlight.arrivalAirportIata,
                destinationCity: extractAirportCity(eTicket.returnFlight.arrivalAirportId),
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

      {canChangeFlight && (
        <div className="max-w-2xl mx-auto p-4 bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] flex-shrink-0">
              <CalendarIcon className="w-4 h-4" />
            </span>
            <div>
              <div className="text-xs font-bold text-[var(--ink)]">
                {hasPendingChange ? "Pending flight change in progress" : "Change flight date or departure"}
              </div>
              <div className="text-[11px] text-[var(--muted)]">
                {hasPendingChange
                  ? "Complete fare difference payment or cancel the held change to keep this flight."
                  : "Switch to another scheduled flight on the same carrier, route, and cabin."}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenChangeFlight}
            className={cn(
              "px-4 py-2 border border-[var(--ink)] text-xs font-semibold rounded-full cursor-pointer inline-flex items-center gap-1.5",
              hasPendingChange
                ? "bg-[var(--terracotta)] border-[var(--terracotta)] text-white hover:opacity-90"
                : "bg-white text-[var(--ink)] hover:bg-[var(--panel-gray)]",
              TACTILE_BUTTON
            )}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>{hasPendingChange ? "Manage Pending Change" : "Change Flight"}</span>
          </button>
        </div>
      )}

      {canChangeSeats && (
        <div className="max-w-2xl mx-auto p-4 bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] flex-shrink-0">
              <SeatIcon className="w-4 h-4" />
            </span>
            <div>
              <div className="text-xs font-bold text-[var(--ink)]">Cabin seat assignment</div>
              <div className="text-[11px] text-[var(--muted)]">
                Choose or change seats for seated travelers ahead of departure.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSeats}
            className={cn(
              "px-4 py-2 border border-[var(--ink)] bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] cursor-pointer inline-flex items-center gap-1.5",
              TACTILE_BUTTON
            )}
          >
            <SeatIcon className="w-3.5 h-3.5" />
            <span>Select / Change Seats</span>
          </button>
        </div>
      )}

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
  isReleasing,
  onReleaseHold,
}: {
  booking: FlightBookingRecord;
  outboundFlightNumber?: string;
  isReleasing: boolean;
  onReleaseHold: () => void;
}) {
  return (
    <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white text-center space-y-5">
      <ShieldCheckIcon className="w-10 h-10 text-[var(--terracotta)] mx-auto" />
      <div>
        <h2 className="text-lg font-bold text-[var(--ink)]">
          Payment Pending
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
          disabled={isReleasing}
          onClick={onReleaseHold}
          className="px-6 py-3 border border-[var(--rule)] text-xs font-semibold text-[var(--status-alert)] rounded-full hover:bg-[var(--status-alert-bg)] cursor-pointer disabled:opacity-50"
        >
          {isReleasing ? "Releasing..." : "Release Seat Hold"}
        </button>
      </div>
    </div>
  );
}

function CancelledView({ booking }: { booking: FlightBookingRecord }) {
  const { formatPrice } = useCurrency();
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
          <span className="text-[var(--status-confirmed)]">{formatPrice(booking.refundAmount || 0)}</span>
        </div>
      </div>
    </div>
  );
}

export function BookingDetailClient({ initialBooking, initialETicket }: BookingDetailClientProps) {
  const router = useRouter();
  const { formatPrice } = useCurrency();
  const [booking, setBooking] = useState<FlightBookingRecord>(initialBooking);
  const [eTicket, setETicket] = useState<ETicketPayload | null | undefined>(initialETicket);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isSeatModalOpen, setIsSeatModalOpen] = useState(false);
  const [isChangeFlightOpen, setIsChangeFlightOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isReloading, startReloadTransition] = useTransition();
  const [isReleasing, setIsReleasing] = useState(false);
  const [cancelError, setCancelError] = useState<string | undefined>();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const outbound =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? (booking.flightId as PopulatedFlightSummary)
      : null;

  const canChangeSeats =
    booking.status === "CONFIRMED" &&
    (booking.passengers?.length ?? 0) > 0 &&
    outbound?.status !== "Cancelled" &&
    (!outbound?.departureTimeUtc ||
      new Date(outbound.departureTimeUtc).getTime() > nowMs);

  const canChangeFlight =
    booking.status === "CONFIRMED" &&
    outbound?.status !== "Cancelled" &&
    (!outbound?.departureTimeUtc ||
      new Date(outbound.departureTimeUtc).getTime() > nowMs);

  const hasPendingChange = Boolean(
    booking.pendingChange &&
      new Date(booking.pendingChange.holdExpiresAt).getTime() > nowMs
  );

  useEffect(() => {
    if (!isSeatModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsSeatModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSeatModalOpen]);

  const handleSeatsSaved = async (updatedBooking: FlightBookingRecord) => {
    setBooking((prev) => ({
      ...updatedBooking,
      flightId:
        typeof updatedBooking.flightId === "object" && updatedBooking.flightId !== null
          ? updatedBooking.flightId
          : prev.flightId,
      returnFlightId:
        typeof updatedBooking.returnFlightId === "object" && updatedBooking.returnFlightId !== null
          ? updatedBooking.returnFlightId
          : prev.returnFlightId,
    }));
    setIsSeatModalOpen(false);
    if (booking.status === "CONFIRMED") {
      try {
        const refreshed = await fetchFlightETicket(booking._id);
        setETicket(refreshed);
      } catch {
        // Fallback: server refresh below will sync state
      }
    }
    router.refresh();
  };

  const handleFlightChanged = async (updatedBooking: FlightBookingRecord) => {
    try {
      const [freshBooking, freshETicket] = await Promise.all([
        fetchFlightBookingById(booking._id).catch(() => null),
        fetchFlightETicket(booking._id).catch(() => null),
      ]);
      if (freshBooking) {
        setBooking(freshBooking);
      } else {
        setBooking((prev) => ({
          ...updatedBooking,
          flightId:
            typeof updatedBooking.flightId === "object" && updatedBooking.flightId !== null
              ? updatedBooking.flightId
              : prev.flightId,
          returnFlightId:
            typeof updatedBooking.returnFlightId === "object" && updatedBooking.returnFlightId !== null
              ? updatedBooking.returnFlightId
              : prev.returnFlightId,
        }));
      }
      if (freshETicket) {
        setETicket(freshETicket);
      }
    } finally {
      router.refresh();
    }
  };

  const handleReleaseHold = async () => {
    try {
      setIsReleasing(true);
      const expiredBooking = await releaseFlightHold(booking._id);
      setBooking((prev) => ({
        ...expiredBooking,
        flightId:
          typeof expiredBooking.flightId === "object" && expiredBooking.flightId !== null
            ? expiredBooking.flightId
            : prev.flightId,
        returnFlightId:
          typeof expiredBooking.returnFlightId === "object" && expiredBooking.returnFlightId !== null
            ? expiredBooking.returnFlightId
            : prev.returnFlightId,
      }));
      toast.success("Seat hold released", { id: "booking-detail-status" });
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to release seat hold", {
        id: "booking-detail-status",
      });
    } finally {
      setIsReleasing(false);
    }
  };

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
      toast.success("Reservation cancelled. Policy refund calculated.", {
        id: "booking-detail-status",
      });
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to cancel booking";
      setCancelError(msg);
      toast.error(msg, { id: "booking-detail-status" });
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
        <div className="flex items-center gap-2.5">
          {booking.bookingReference && (
            <div className="inline-flex items-center gap-1.5">
              <span className="text-xs font-bold text-[var(--ink)]">{booking.bookingReference}</span>
              <CopyButton
                value={booking.bookingReference}
                ariaLabel="Copy booking reference"
                toastMessage="Booking reference copied."
                className="p-1 rounded-full text-[var(--muted)] hover:text-[var(--ink)]"
              />
            </div>
          )}
          <DetailStatusBadge status={booking.status} />
        </div>
      </div>

      {booking.status === "COMPLETED" && (
        <section className="mx-auto max-w-xl space-y-3 border border-[var(--rule)] p-8">
          <h2 className="text-xl font-semibold">Trip details</h2>
          {[booking.flightId, booking.returnFlightId].map((leg) =>
            leg && typeof leg === "object" ? (
              <p key={leg._id}>{leg.flightNumber} · {leg.departureAirportIata} → {leg.arrivalAirportIata} · {leg.departureDateLocal}</p>
            ) : null
          )}
          <p>{booking.passengers?.map(p => p.firstName + " " + p.lastName).join(", ")}</p>
          <p>{booking.cabinClass} · {formatPrice(booking.priceBreakdown.totalPrice)}</p>
        </section>
      )}

      {booking.status === "CONFIRMED" && eTicket && (
        <ConfirmedView
          eTicket={eTicket}
          canChangeSeats={canChangeSeats}
          canChangeFlight={canChangeFlight}
          hasPendingChange={hasPendingChange}
          onOpenSeats={() => setIsSeatModalOpen(true)}
          onOpenChangeFlight={() => setIsChangeFlightOpen(true)}
          onOpenCancel={() => setIsCancelOpen(true)}
        />
      )}

      {booking.status === "CONFIRMED" && !eTicket && (
        <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[var(--ink)]">Confirmed Reservation</h2>
            <p className="text-xs text-[var(--muted)]">
              Booking reference {booking.bookingReference || booking._id} is confirmed for{" "}
              {formatPrice(booking.priceBreakdown.totalPrice)}.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--rule)]">
            <button
              type="button"
              disabled={isReloading}
              onClick={() => startReloadTransition(() => router.refresh())}
              className={cn(
                "px-5 py-2 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50",
                TACTILE_BUTTON
              )}
            >
              <RestartIcon className={cn("w-3.5 h-3.5", isReloading && "animate-spin")} />
              <span>{isReloading ? "Reloading…" : "Reload E-Ticket"}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCancelOpen(true)}
              className={cn(
                "px-5 py-2 border border-[var(--status-alert)] text-[var(--status-alert)] text-xs font-semibold rounded-full hover:bg-[var(--status-alert-bg)] cursor-pointer",
                TACTILE_BUTTON
              )}
            >
              Cancel Reservation
            </button>
          </div>
        </div>
      )}

      {booking.status === "PENDING_PAYMENT" && (
        <HeldView
          booking={booking}
          outboundFlightNumber={outbound?.flightNumber}
          isReleasing={isReleasing}
          onReleaseHold={handleReleaseHold}
        />
      )}

      {booking.status === "CANCELLED" && <CancelledView booking={booking} />}

      {booking.status === "EXPIRED" && (
        <div className="max-w-xl mx-auto border border-[var(--rule)] rounded-none rounded-br-[25px] p-8 bg-white text-center space-y-4">
          <h2 className="text-lg font-bold text-[var(--status-alert)]">Seat Hold Expired</h2>
          <p className="text-xs text-[var(--muted)]">This reservation was not completed within the 10-minute window.</p>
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

      <ChangeFlightDialog
        isOpen={isChangeFlightOpen}
        booking={booking}
        onClose={() => setIsChangeFlightOpen(false)}
        onChanged={handleFlightChanged}
      />

      <AnimatePresence>
        {isSeatModalOpen && (
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Select or change seats"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsSeatModalOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto print:hidden"
          >
            <m.div
              data-lenis-prevent
              data-lenis-prevent-wheel
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-2xl bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] p-6 sm:p-8 max-h-[90vh] overflow-y-auto overscroll-contain"
            >
              <button
                type="button"
                aria-label="Close seat selection"
                onClick={() => setIsSeatModalOpen(false)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--ink)] transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
              <SeatMapPicker
                booking={booking}
                mode="modal"
                onSaved={handleSeatsSaved}
              />
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
