"use client";

import { useImperativeHandle, useState, type RefObject } from "react";
import { m } from "motion/react";
import {
  CopyButton,
  EditorialModal,
  KINETIC_EASE,
  SlidingTabIndicator,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import {
  FlightBookingRecord,
  FlightBookingStatus,
  FlightDetail,
  FlightManifestResponse,
  ManifestPassenger,
} from "@/types/flights";
import { CABIN_LABELS } from "@/lib/flights";
import {
  ArrowRightIcon,
  ClockIcon,
  DocumentTextIcon,
  DownloadIcon,
  RestartIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { useCurrency } from "@/components/providers/currency-provider";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

type BookingStatusFilter = "ALL" | FlightBookingStatus;

const BOOKING_STATUS_FILTERS: Array<{ id: BookingStatusFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "CONFIRMED", label: "Confirmed" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "COMPLETED", label: "Completed" },
  { id: "PENDING_PAYMENT", label: "Pending" },
];

const BOOKING_STATUS_BADGES: Record<
  FlightBookingStatus,
  { label: string; className: string }
> = {
  CONFIRMED: {
    label: "Confirmed",
    className:
      "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]",
  },
  CANCELLED: {
    label: "Cancelled",
    className:
      "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)]",
  },
  PENDING_PAYMENT: {
    label: "Pending Payment",
    className:
      "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]",
  },
  EXPIRED: {
    label: "Expired",
    className: "bg-[var(--panel-gray)] text-[var(--muted)] border-[var(--rule)]",
  },
};

function getBookingPassengerSummary(booking: FlightBookingRecord): {
  names: string;
  accountNote?: string;
  assignedSeats: string[];
} {
  const populatedUser =
    typeof booking.userId === "object" && booking.userId !== null
      ? booking.userId
      : null;

  const passengerNames = (booking.passengers ?? [])
    .map((p) => `${p.firstName} ${p.lastName}`.trim())
    .filter(Boolean);

  const assignedSeats = (booking.passengers ?? [])
    .map((p) => p.seatNumber?.trim())
    .filter((seat): seat is string => Boolean(seat));

  if (passengerNames.length > 0) {
    const accountLabel = populatedUser?.email || populatedUser?.name;
    return {
      names: passengerNames.join(", "),
      accountNote: accountLabel && accountLabel !== passengerNames[0] ? accountLabel : undefined,
      assignedSeats,
    };
  }

  if (populatedUser?.name) {
    return {
      names: populatedUser.name,
      accountNote: populatedUser.email,
      assignedSeats,
    };
  }

  return {
    names: populatedUser?.email || "Registered Traveler",
    assignedSeats,
  };
}

function TableSkeletonRows({ columns, rows = 4 }: { columns: number; rows?: number }) {
  return (
    <div className="overflow-x-auto border border-[var(--rule)] rounded-none rounded-br-[18px] bg-white">
      <div className="divide-y divide-[var(--rule)]">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid gap-4 px-4 py-3.5 animate-pulse"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, colIdx) => (
              <div
                key={colIdx}
                className={cn(
                  "h-3.5 bg-[var(--panel-gray)]",
                  colIdx === 0 ? "w-20" : colIdx === columns - 1 ? "w-16" : "w-full max-w-[140px]"
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function FlightManifestSummaryCard({
  selectedFlight,
  isLoading,
  isDownloading,
  confirmedBookingsCount,
  cancelledBookingsCount,
  manifest,
  onOpenJson,
  onDownloadCsv,
}: {
  selectedFlight: FlightDetail;
  isLoading: boolean;
  isDownloading: boolean;
  confirmedBookingsCount: number;
  cancelledBookingsCount: number;
  manifest: FlightManifestResponse | null;
  onOpenJson: () => void;
  onDownloadCsv: () => void;
}) {
  const depTz = selectedFlight.departureAirport?.timezone;

  return (
    <div className="p-5 rounded-none rounded-br-[22px] bg-[var(--panel-gray)]/75 border border-[var(--rule)] space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-base font-extrabold text-[var(--ink)] tracking-tight">
              {selectedFlight.flightNumber}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
              <span>{selectedFlight.departureAirportIata}</span>
              <ArrowRightIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
              <span>{selectedFlight.arrivalAirportIata}</span>
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full border bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)] tabular-nums">
              {isLoading ? "Loading..." : `${confirmedBookingsCount} Confirmed`}
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full border bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)] tabular-nums">
              {isLoading ? "..." : `${cancelledBookingsCount} Cancelled`}
            </span>
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full border bg-white text-[var(--ink)] border-[var(--rule)] tabular-nums">
              {manifest ? `${manifest.totalPassengers} Confirmed Passengers` : "..."}
            </span>
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] tabular-nums">
            <ClockIcon className="w-3.5 h-3.5 shrink-0" />
            <span>
              Departure: {selectedFlight.departureDateLocal} at {selectedFlight.departureTimeLocal}
              {depTz ? ` (${depTz})` : " (Local)"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isLoading || !manifest}
            onClick={onOpenJson}
            className={cn(
              "inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold bg-white border border-[var(--rule)] text-[var(--ink)] rounded-full hover:border-[var(--ink)] disabled:opacity-50 cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            <DocumentTextIcon className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            disabled={isDownloading || isLoading}
            onClick={onDownloadCsv}
            className={cn(
              "inline-flex items-center gap-1.5 h-10 px-5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] disabled:opacity-50 cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            {isDownloading ? (
              <RestartIcon className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <DownloadIcon className="w-3.5 h-3.5" />
            )}
            <span>{isDownloading ? "Downloading..." : "Download CSV"}</span>
          </button>
        </div>
      </div>

      {/* Seats Remaining per Cabin Category (FLT-29) */}
      {selectedFlight.cabins && selectedFlight.cabins.length > 0 && (
        <div className="pt-4 border-t border-[var(--rule)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
              Remaining Seats by Cabin
            </span>
            <span className="text-xs text-[var(--muted)] tabular-nums">
              {selectedFlight.cabins.reduce((sum, c) => sum + c.availableSeats, 0)} of{" "}
              {selectedFlight.cabins.reduce((sum, c) => sum + c.seatCount, 0)} total seats open
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {selectedFlight.cabins.map((cabin) => {
              const used = cabin.bookedSeats + cabin.heldSeats;
              const pct = cabin.seatCount > 0 ? Math.min(100, Math.round((used / cabin.seatCount) * 100)) : 0;
              const isSoldOut = cabin.availableSeats <= 0;
              const isLow = cabin.availableSeats > 0 && cabin.availableSeats <= 5;
              return (
                <div
                  key={cabin.cabinClass}
                  className="bg-white border border-[var(--rule)] px-3.5 py-2.5 space-y-1.5 tabular-nums"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      {CABIN_LABELS[cabin.cabinClass] ?? cabin.cabinClass}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-extrabold",
                        isSoldOut
                          ? "text-[var(--status-alert)]"
                          : isLow
                            ? "text-[var(--terracotta)]"
                            : "text-[var(--ink)]"
                      )}
                    >
                      {cabin.availableSeats} left
                    </span>
                  </div>
                  <div className="h-1 w-full bg-[var(--panel-gray)] overflow-hidden">
                    <m.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.45, ease: KINETIC_EASE }}
                      className={cn(
                        "h-full",
                        isSoldOut
                          ? "bg-[var(--status-alert)]"
                          : pct >= 80
                            ? "bg-[var(--terracotta)]"
                            : "bg-[var(--ink)]"
                      )}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
                    <span>
                      {cabin.bookedSeats} booked
                      {cabin.heldSeats > 0 ? ` · ${cabin.heldSeats} held` : ""}
                    </span>
                    <span>{cabin.seatCount} cap</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function BookingStatusDetails({ booking }: { booking: FlightBookingRecord }) {
  const { formatPrice } = useCurrency();
  if (booking.status === "CANCELLED") {
    return (
      <div className="space-y-0.5">
        <div className="font-semibold text-[var(--status-alert)]">
          Refund: {formatPrice(booking.refundAmount ?? 0)}
        </div>
        {booking.cancellationReason && (
          <div className="text-xs truncate max-w-[220px]" title={booking.cancellationReason}>
            {booking.cancellationReason}
          </div>
        )}
      </div>
    );
  }
  if (booking.eTicketCode) {
    return <span className="font-medium text-[var(--ink)]">{booking.eTicketCode}</span>;
  }
  return "—";
}

function FlightBookingLedgerRow({ booking }: { booking: FlightBookingRecord }) {
  const { formatPrice } = useCurrency();
  const summary = getBookingPassengerSummary(booking);
  const badge = BOOKING_STATUS_BADGES[booking.status] || {
    label: booking.status,
    className: "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)]",
  };
  const paxTotal =
    (booking.adultCount ?? booking.passengerCount) +
    (booking.childCount ?? 0) +
    (booking.infantCount ?? 0);

  return (
    <tr className="hover:bg-[var(--panel-gray)]/50 transition-colors">
      <td className="py-3 px-4 font-bold text-[var(--ink)] tracking-wider whitespace-nowrap">
        {booking.bookingReference || booking._id.slice(-8).toUpperCase()}
      </td>
      <td className="py-3 px-4">
        <div className="font-semibold text-[var(--ink)]">{summary.names}</div>
        {summary.accountNote && (
          <div className="text-xs text-[var(--muted)]">{summary.accountNote}</div>
        )}
      </td>
      <td className="py-3 px-4 whitespace-nowrap">
        <span
          className={cn(
            "inline-block px-2.5 py-0.5 text-[11px] font-bold rounded-full border",
            badge.className
          )}
        >
          {badge.label}
        </span>
      </td>
      <td className="py-3 px-4">
        <div className="font-medium text-[var(--ink)] whitespace-nowrap">
          {booking.cabinClass} · {paxTotal} {paxTotal === 1 ? "seat" : "seats"}
        </div>
        {summary.assignedSeats.length > 0 && (
          <div className="text-xs text-[var(--muted)]">
            Assigned: {summary.assignedSeats.join(", ")}
          </div>
        )}
      </td>
      <td className="py-3 px-4 font-bold text-[var(--ink)] whitespace-nowrap">
        {formatPrice(booking.priceBreakdown?.totalPrice ?? 0)}
      </td>
      <td className="py-3 px-4 text-[var(--muted)]">
        <BookingStatusDetails booking={booking} />
      </td>
    </tr>
  );
}

export function FlightBookingsLedgerSection({
  bookings,
  bookingStatusFilter,
  bookingsPage,
  isLoading,
  onSelectFilter,
  onPageChange,
}: {
  bookings: FlightBookingRecord[];
  bookingStatusFilter: BookingStatusFilter;
  bookingsPage: number;
  isLoading: boolean;
  onSelectFilter: (filter: BookingStatusFilter) => void;
  onPageChange: (page: number) => void;
}) {
  const filteredBookings =
    bookingStatusFilter === "ALL"
      ? bookings
      : bookings.filter((b) => b.status === bookingStatusFilter);
  const bookingsTotalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safeBookingsPage = Math.min(bookingsPage, bookingsTotalPages);
  const paginatedBookings = filteredBookings.slice(
    (safeBookingsPage - 1) * PAGE_SIZE,
    safeBookingsPage * PAGE_SIZE
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--ink)]">
            Flight Bookings ({filteredBookings.length})
          </h3>
          <p className="text-sm text-[var(--muted)]">
            Reservation ledger showing booking references, passenger names, cabins, seats, and status.
          </p>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {BOOKING_STATUS_FILTERS.map((tab) => {
            const count =
              tab.id === "ALL"
                ? bookings.length
                : bookings.filter((b) => b.status === tab.id).length;
            const isActive = bookingStatusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectFilter(tab.id)}
                className={cn(
                  "relative px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer tabular-nums whitespace-nowrap",
                  TACTILE_BUTTON,
                  isActive
                    ? "text-white"
                    : "bg-[var(--panel-gray)] text-[var(--muted)] hover:text-[var(--ink)]"
                )}
              >
                {isActive && (
                  <SlidingTabIndicator
                    layoutId="manifestBookingFilterPill"
                    className="absolute inset-0 rounded-full bg-[var(--ink)]"
                  />
                )}
                <span className="relative z-10">
                  {tab.label} ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <TableSkeletonRows columns={6} rows={4} />
      ) : filteredBookings.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-[var(--rule)] rounded-none rounded-br-[18px]">
          <UsersIcon className="w-7 h-7 text-[var(--muted)] mx-auto" />
          <h4 className="text-sm font-bold text-[var(--ink)]">
            No {bookingStatusFilter === "ALL" ? "" : `${bookingStatusFilter.toLowerCase().replace("_", " ")} `}bookings for this flight
          </h4>
          <p className="text-sm text-[var(--muted)] max-w-sm mx-auto">
            Confirmed and cancelled reservations associated with this flight will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-[var(--rule)] rounded-none rounded-br-[18px]">
            <table className="w-full text-left text-sm tabular-nums">
              <caption className="sr-only">Flight bookings ledger</caption>
              <thead className="bg-[var(--panel-gray)] border-b border-[var(--rule)] text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="py-3 px-4">Booking Ref</th>
                  <th scope="col" className="py-3 px-4">Passengers</th>
                  <th scope="col" className="py-3 px-4">Status</th>
                  <th scope="col" className="py-3 px-4">Cabin &amp; Seats</th>
                  <th scope="col" className="py-3 px-4">Total Fare</th>
                  <th scope="col" className="py-3 px-4">Details / Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)] bg-white">
                {paginatedBookings.map((b) => (
                  <FlightBookingLedgerRow key={b._id} booking={b} />
                ))}
              </tbody>
            </table>
          </div>

          <PaginationControls
            currentPage={safeBookingsPage}
            totalPages={bookingsTotalPages}
            totalItems={filteredBookings.length}
            pageSize={PAGE_SIZE}
            itemLabel="bookings"
            onPageChange={onPageChange}
          />
        </div>
      )}
    </section>
  );
}

function formatManifestBaggage(p: ManifestPassenger): string {
  if ((p.extraBagsCount ?? 0) > 0) {
    return `+${p.extraBagsCount} ${p.extraBagsCount === 1 ? "bag" : "bags"}`;
  }
  if (p.extraBaggageKg > 0) {
    return `+${p.extraBaggageKg} kg`;
  }
  return "Included";
}

export function ConfirmedPassengerManifestSection({
  passengers,
  manifestPage,
  isLoading,
  onPageChange,
}: {
  passengers: ManifestPassenger[];
  manifestPage: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
}) {
  const manifestTotalPages = Math.max(1, Math.ceil(passengers.length / PAGE_SIZE));
  const safeManifestPage = Math.min(manifestPage, manifestTotalPages);
  const paginatedPassengers = passengers.slice(
    (safeManifestPage - 1) * PAGE_SIZE,
    safeManifestPage * PAGE_SIZE
  );

  return (
    <section className="space-y-4 pt-6 border-t border-[var(--rule)]">
      <div>
        <h3 className="text-base font-bold text-[var(--ink)]">
          Confirmed Passenger Manifest ({passengers.length})
        </h3>
        <p className="text-sm text-[var(--muted)]">
          Verified passenger roster for confirmed bookings on this service, ready for JSON or CSV export.
        </p>
      </div>

      {isLoading ? (
        <TableSkeletonRows columns={6} rows={4} />
      ) : passengers.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-[var(--rule)] rounded-none rounded-br-[18px]">
          <UsersIcon className="w-7 h-7 text-[var(--muted)] mx-auto" />
          <h4 className="text-sm font-bold text-[var(--ink)]">
            No confirmed passengers on this flight yet
          </h4>
          <p className="text-sm text-[var(--muted)] max-w-sm mx-auto">
            Confirmed passenger bookings will automatically appear in this manifest with passport details and e-tickets.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-[var(--rule)] rounded-none rounded-br-[18px]">
            <table className="w-full text-left text-sm tabular-nums">
              <caption className="sr-only">Confirmed passenger manifest table</caption>
              <thead className="bg-[var(--panel-gray)] border-b border-[var(--rule)] text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="py-3 px-4">Passenger Name</th>
                  <th scope="col" className="py-3 px-4">Passport / ID</th>
                  <th scope="col" className="py-3 px-4">Date of Birth</th>
                  <th scope="col" className="py-3 px-4">Nationality</th>
                  <th scope="col" className="py-3 px-4">Cabin</th>
                  <th scope="col" className="py-3 px-4">Extra Baggage</th>
                  <th scope="col" className="py-3 px-4">Booking Ref</th>
                  <th scope="col" className="py-3 px-4">E-Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)] bg-white">
                {paginatedPassengers.map((p) => (
                  <tr
                    key={`${p.bookingReference}-${p.eTicketCode || "tkt"}-${p.passportNumber}-${p.firstName}-${p.lastName}-${p.dateOfBirth || ""}`}
                    className="hover:bg-[var(--panel-gray)]/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-[var(--ink)] whitespace-nowrap">
                      {p.firstName} {p.lastName}
                    </td>
                    <td className="py-3 px-4 text-[var(--muted)]">{p.passportNumber || "—"}</td>
                    <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">
                      {p.dateOfBirth || "—"}
                    </td>
                    <td className="py-3 px-4 text-[var(--muted)]">{p.nationality || "—"}</td>
                    <td className="py-3 px-4 font-medium text-[var(--ink)] whitespace-nowrap">
                      {p.cabinClass}
                    </td>
                    <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">
                      {formatManifestBaggage(p)}
                    </td>
                    <td className="py-3 px-4 font-bold text-[var(--ink)] tracking-wider whitespace-nowrap">
                      {p.bookingReference}
                    </td>
                    <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">
                      {p.eTicketCode || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationControls
            currentPage={safeManifestPage}
            totalPages={manifestTotalPages}
            totalItems={passengers.length}
            pageSize={PAGE_SIZE}
            itemLabel="passengers"
            onPageChange={onPageChange}
          />
        </div>
      )}
    </section>
  );
}

export function ManifestJsonDialog({
  isOpen: controlledIsOpen,
  onClose,
  dialogRef,
  flightNumber,
  manifest,
}: {
  isOpen?: boolean;
  onClose?: () => void;
  dialogRef?: RefObject<HTMLDialogElement | null>;
  flightNumber?: string;
  manifest: FlightManifestResponse | null;
}) {
  const [internalOpen, setInternalOpen] = useState(false);

  useImperativeHandle(
    dialogRef,
    () =>
      ({
        showModal: () => setInternalOpen(true),
        close: () => setInternalOpen(false),
      }) as unknown as HTMLDialogElement,
    []
  );

  const modalOpen = controlledIsOpen ?? internalOpen;

  const handleClose = () => {
    setInternalOpen(false);
    onClose?.();
  };

  return (
    <EditorialModal
      isOpen={modalOpen}
      title={`Manifest JSON Payload — ${flightNumber ?? ""}`}
      maxWidthClass="max-w-2xl"
      onClose={handleClose}
    >
      <div className="space-y-4">
        <div className="max-h-80 overflow-y-auto overscroll-contain bg-[var(--panel-gray)] border border-[var(--rule)] p-4 rounded-none text-xs leading-relaxed text-[var(--ink)] whitespace-pre-wrap select-all font-mono">
          {manifest ? JSON.stringify(manifest, null, 2) : "No data available."}
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className={cn(
              "h-10 px-4 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            Close
          </button>
          <CopyButton
            value={() => (manifest ? JSON.stringify(manifest, null, 2) : "")}
            variant="copy"
            label="Copy JSON"
            copiedLabel="Copied"
            toastMessage="Manifest JSON copied to clipboard"
            className="h-10 px-5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)]"
          />
        </div>
      </div>
    </EditorialModal>
  );
}
