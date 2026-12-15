"use client";

import { useImperativeHandle, useState, type RefObject } from "react";
import { EditorialModal } from "@/components/ui/micro-interactions";
import {
  FlightBookingRecord,
  FlightBookingStatus,
  FlightDetail,
  FlightManifestResponse,
  ManifestPassenger,
} from "@/types/flights";
import { DownloadIcon, UsersIcon } from "@/components/ui/icons";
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

function getBookingCustomerLabel(booking: FlightBookingRecord): {
  primary: string;
  secondary?: string;
} {
  const populatedUser =
    typeof booking.userId === "object" && booking.userId !== null
      ? booking.userId
      : null;
  const leadPax = booking.passengers?.[0];
  const paxName = leadPax
    ? `${leadPax.firstName} ${leadPax.lastName}`.trim()
    : "";

  if (populatedUser?.name) {
    return {
      primary: populatedUser.name,
      secondary: populatedUser.email,
    };
  }
  if (paxName) {
    return {
      primary: paxName,
      secondary: populatedUser?.email,
    };
  }
  return {
    primary: populatedUser?.email || "Registered Traveler",
  };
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
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-none rounded-br-[18px] bg-[var(--panel-gray)] border border-[var(--rule)]">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-[var(--ink)] tracking-tight">
            {selectedFlight.flightNumber}
          </span>
          <span className="text-xs font-semibold text-[var(--ink)]">
            {selectedFlight.departureAirportIata} → {selectedFlight.arrivalAirportIata}
          </span>
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full border bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)] tabular-nums">
            {isLoading ? "Loading..." : `${confirmedBookingsCount} Confirmed`}
          </span>
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full border bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)] tabular-nums">
            {isLoading ? "..." : `${cancelledBookingsCount} Cancelled`}
          </span>
          <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full border bg-white text-[var(--ink)] border-[var(--rule)] tabular-nums">
            {manifest ? `${manifest.totalPassengers} Confirmed Passengers` : "..."}
          </span>
        </div>
        <p className="text-xs text-[var(--muted)] tabular-nums">
          Departure: {selectedFlight.departureDateLocal} at {selectedFlight.departureTimeLocal} (Local)
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isLoading || !manifest}
          onClick={onOpenJson}
          className="px-3.5 py-1.5 text-xs font-semibold bg-white border border-[var(--rule)] text-[var(--ink)] rounded-full hover:bg-[var(--panel-gray)] transition-colors disabled:opacity-50 cursor-pointer"
        >
          Export JSON
        </button>
        <button
          type="button"
          disabled={isDownloading || isLoading}
          onClick={onDownloadCsv}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50 cursor-pointer"
        >
          <DownloadIcon className="w-3.5 h-3.5" />
          <span>{isDownloading ? "Downloading..." : "Download CSV"}</span>
        </button>
      </div>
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
          <div className="text-[11px] truncate max-w-[220px]" title={booking.cancellationReason}>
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
  const customer = getBookingCustomerLabel(booking);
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
      <td className="py-2.5 px-3 font-bold text-[var(--ink)] tracking-wider">
        {booking.bookingReference || booking._id.slice(-8).toUpperCase()}
      </td>
      <td className="py-2.5 px-3">
        <div className="font-semibold text-[var(--ink)]">{customer.primary}</div>
        {customer.secondary && (
          <div className="text-[11px] text-[var(--muted)]">{customer.secondary}</div>
        )}
      </td>
      <td className="py-2.5 px-3">
        <span
          className={cn(
            "inline-block px-2.5 py-0.5 text-[10px] font-bold rounded-full border",
            badge.className
          )}
        >
          {badge.label}
        </span>
      </td>
      <td className="py-2.5 px-3 text-[var(--ink)] font-medium">
        {booking.cabinClass} · {paxTotal} pax
      </td>
      <td className="py-2.5 px-3 font-bold text-[var(--ink)]">
        {formatPrice(booking.priceBreakdown?.totalPrice ?? 0)}
      </td>
      <td className="py-2.5 px-3 text-[var(--muted)]">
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
          <h3 className="text-sm font-bold text-[var(--ink)]">
            Flight Bookings ({filteredBookings.length})
          </h3>
          <p className="text-xs text-[var(--muted)]">
            Complete reservation ledger including confirmed, cancelled, completed, and pending bookings.
          </p>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {BOOKING_STATUS_FILTERS.map((tab) => {
            const count =
              tab.id === "ALL"
                ? bookings.length
                : bookings.filter((b) => b.status === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectFilter(tab.id)}
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer tabular-nums whitespace-nowrap",
                  bookingStatusFilter === tab.id
                    ? "bg-[var(--ink)] text-white"
                    : "bg-[var(--panel-gray)] text-[var(--muted)] hover:text-[var(--ink)]"
                )}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 text-center">
          <p className="text-xs font-semibold text-[var(--muted)]">Loading flight bookings...</p>
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="py-10 text-center space-y-2 border border-dashed border-[var(--rule)] rounded-none rounded-br-[18px]">
          <UsersIcon className="w-7 h-7 text-[var(--muted)] mx-auto" />
          <h4 className="text-sm font-bold text-[var(--ink)]">
            No {bookingStatusFilter === "ALL" ? "" : `${bookingStatusFilter.toLowerCase().replace("_", " ")} `}bookings for this flight
          </h4>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
            Confirmed and cancelled reservations associated with this flight will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-[var(--rule)] rounded-none rounded-br-[18px]">
            <table className="w-full text-left text-xs tabular-nums">
              <caption className="sr-only">Flight bookings ledger</caption>
              <thead className="bg-[var(--panel-gray)] border-b border-[var(--rule)] text-[11px] font-bold text-[var(--muted)]">
                <tr>
                  <th scope="col" className="py-2.5 px-3">Booking Ref</th>
                  <th scope="col" className="py-2.5 px-3">Account / Traveler</th>
                  <th scope="col" className="py-2.5 px-3">Status</th>
                  <th scope="col" className="py-2.5 px-3">Cabin &amp; Pax</th>
                  <th scope="col" className="py-2.5 px-3">Total Fare</th>
                  <th scope="col" className="py-2.5 px-3">Details / Refund</th>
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
        <h3 className="text-sm font-bold text-[var(--ink)]">
          Confirmed Passenger Manifest ({passengers.length})
        </h3>
        <p className="text-xs text-[var(--muted)]">
          Verified passenger list for confirmed bookings on this service, ready for JSON or CSV export.
        </p>
      </div>

      {isLoading ? (
        <div className="py-10 text-center">
          <p className="text-xs font-semibold text-[var(--muted)]">Loading passenger manifest...</p>
        </div>
      ) : passengers.length === 0 ? (
        <div className="py-10 text-center space-y-2 border border-dashed border-[var(--rule)] rounded-none rounded-br-[18px]">
          <UsersIcon className="w-7 h-7 text-[var(--muted)] mx-auto" />
          <h4 className="text-sm font-bold text-[var(--ink)]">
            No confirmed passengers on this flight yet
          </h4>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
            Confirmed passenger bookings will automatically appear in this manifest with passport details and e-tickets.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-[var(--rule)] rounded-none rounded-br-[18px]">
            <table className="w-full text-left text-xs tabular-nums">
              <caption className="sr-only">Confirmed passenger manifest table</caption>
              <thead className="bg-[var(--panel-gray)] border-b border-[var(--rule)] text-[11px] font-bold text-[var(--muted)]">
                <tr>
                  <th scope="col" className="py-2.5 px-3">Passenger Name</th>
                  <th scope="col" className="py-2.5 px-3">Passport / ID</th>
                  <th scope="col" className="py-2.5 px-3">Date of Birth</th>
                  <th scope="col" className="py-2.5 px-3">Nationality</th>
                  <th scope="col" className="py-2.5 px-3">Cabin</th>
                  <th scope="col" className="py-2.5 px-3">Extra Baggage</th>
                  <th scope="col" className="py-2.5 px-3">Booking Ref</th>
                  <th scope="col" className="py-2.5 px-3">E-Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)] bg-white">
                {paginatedPassengers.map((p) => (
                  <tr
                    key={`${p.bookingReference}-${p.eTicketCode || "tkt"}-${p.passportNumber}-${p.firstName}-${p.lastName}-${p.dateOfBirth || ""}`}
                    className="hover:bg-[var(--panel-gray)]/50 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-semibold text-[var(--ink)]">
                      {p.firstName} {p.lastName}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--muted)]">{p.passportNumber || "—"}</td>
                    <td className="py-2.5 px-3 text-[var(--muted)]">{p.dateOfBirth || "—"}</td>
                    <td className="py-2.5 px-3 text-[var(--muted)]">{p.nationality || "—"}</td>
                    <td className="py-2.5 px-3 font-medium text-[var(--ink)]">{p.cabinClass}</td>
                    <td className="py-2.5 px-3 text-[var(--muted)]">{formatManifestBaggage(p)}</td>
                    <td className="py-2.5 px-3 font-bold text-[var(--ink)] tracking-wider">
                      {p.bookingReference}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--muted)]">{p.eTicketCode || "—"}</td>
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
  onCopyJson,
}: {
  isOpen?: boolean;
  onClose?: () => void;
  dialogRef?: RefObject<HTMLDialogElement | null>;
  flightNumber?: string;
  manifest: FlightManifestResponse | null;
  onCopyJson: () => void;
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
        <div className="max-h-80 overflow-y-auto overscroll-contain bg-[var(--panel-gray)] p-4 rounded-none text-[11px] leading-relaxed text-[var(--ink)] whitespace-pre-wrap select-all">
          {manifest ? JSON.stringify(manifest, null, 2) : "No data available."}
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onCopyJson}
            className="px-4 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors cursor-pointer"
          >
            Copy JSON
          </button>
        </div>
      </div>
    </EditorialModal>
  );
}
