"use client";

import { useState } from "react";
import { m } from "motion/react";
import { toast } from "sonner";
import { FlightDetail } from "@/types/flights";
import { CABIN_LABELS } from "@/lib/flights";
import { cancelFlight, updateFlightSchedule } from "@/lib/moderator-airline-api";
import { EditorialDateTimePicker } from "@/components/ui/editorial-time-picker";
import {
  EditorialConfirmDialog,
  EditorialModal,
  KINETIC_EASE,
  SlidingTabIndicator,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import {
  AirplaneIcon,
  ArrowRightIcon,
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  DangerTriangleIcon,
  RestartIcon,
  SearchIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { useCurrency } from "@/components/providers/currency-provider";
import { cn } from "@/lib/utils";

const INVENTORY_PAGE_SIZE = 10;
const STATUS_FILTERS = ["All", "Scheduled", "Cancelled", "Departed"] as const;

interface FlightInventoryTableProps {
  flights: FlightDetail[];
  airlineName: string;
  onFlightsUpdated: (updatedFlights: FlightDetail[]) => void;
  onOpenCabinEditor: (flight: FlightDetail) => void;
  onViewManifest: (flight: FlightDetail) => void;
}

function normalizeLocalTime(val: string): string {
  if (val.length === 16) return `${val}:00`;
  return val;
}

export function FlightInventoryTable({
  flights,
  airlineName,
  onFlightsUpdated,
  onOpenCabinEditor,
  onViewManifest,
}: FlightInventoryTableProps) {
  const { formatPrice } = useCurrency();
  const [filter, setFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeFlight, setActiveFlight] = useState<FlightDetail | null>(null);

  // Reschedule Dialog State
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [reschedDep, setReschedDep] = useState("");
  const [reschedArr, setReschedArr] = useState("");
  const [isRescheduling, setIsRescheduling] = useState(false);

  // Cancel Dialog State
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredFlights = flights.filter((f) => {
    if (filter !== "All" && f.status !== filter) return false;
    if (!normalizedQuery) return true;
    const haystack =
      `${f.flightNumber} ${f.departureAirportIata} ${f.arrivalAirportIata} ${f.departureDateLocal}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const totalPages = Math.max(1, Math.ceil(filteredFlights.length / INVENTORY_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedFlights = filteredFlights.slice(
    (safePage - 1) * INVENTORY_PAGE_SIZE,
    safePage * INVENTORY_PAGE_SIZE
  );

  const handleOpenReschedule = (flight: FlightDetail) => {
    setActiveFlight(flight);
    const arrDate = flight.arrivalDateLocal || flight.departureDateLocal;
    setReschedDep(
      flight.departureDateLocal && flight.departureTimeLocal
        ? `${flight.departureDateLocal}T${flight.departureTimeLocal.slice(0, 5)}`
        : ""
    );
    setReschedArr(
      arrDate && flight.arrivalTimeLocal
        ? `${arrDate}T${flight.arrivalTimeLocal.slice(0, 5)}`
        : ""
    );
    setIsRescheduleOpen(true);
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFlight) return;
    if (!reschedDep || !reschedArr) {
      toast.error("Please select both departure and arrival date and time", {
        id: "airline-flight-action",
      });
      return;
    }
    setIsRescheduling(true);
    try {
      const res = await updateFlightSchedule(activeFlight._id, {
        departureTimeLocal: normalizeLocalTime(reschedDep),
        arrivalTimeLocal: normalizeLocalTime(reschedArr),
      });
      if (res.success && res.flight) {
        toast.success(
          `Flight ${activeFlight.flightNumber} rescheduled. Confirmed passengers notified.`,
          { id: "airline-flight-action" }
        );
        onFlightsUpdated(
          flights.map((f) => (f._id === activeFlight._id ? res.flight! : f))
        );
        setIsRescheduleOpen(false);
      } else {
        toast.error(res.error || "Failed to reschedule flight", {
          id: "airline-flight-action",
        });
      }
    } finally {
      setIsRescheduling(false);
    }
  };

  const handleOpenCancel = (flight: FlightDetail) => {
    setActiveFlight(flight);
    setIsCancelOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!activeFlight) return;
    setIsCancelling(true);
    try {
      const res = await cancelFlight(activeFlight._id);
      if (res.success && res.flight) {
        toast.success(
          `Flight ${activeFlight.flightNumber} cancelled. Refunds and notifications queued.`,
          { id: "airline-flight-action" }
        );
        onFlightsUpdated(
          flights.map((f) => (f._id === activeFlight._id ? res.flight! : f))
        );
        setIsCancelOpen(false);
      } else {
        toast.error(res.error || "Failed to cancel flight", {
          id: "airline-flight-action",
        });
      }
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-5 sm:p-8 space-y-6">
      {/* Toolbar: Search + Spring Status Filter Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--rule)] pb-5">
        <div className="relative flex-1 max-w-sm">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={`Search ${airlineName} flights or routes…`}
            aria-label="Search flights or routes"
            className="w-full h-10 pl-10 pr-9 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCurrentPage(1);
              }}
              aria-label="Clear flight search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {STATUS_FILTERS.map((status) => {
            const count =
              status === "All"
                ? flights.length
                : flights.filter((f) => f.status === status).length;
            const active = filter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setFilter(status);
                  setCurrentPage(1);
                }}
                className={cn(
                  "relative px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap tabular-nums",
                  active
                    ? "text-white"
                    : "bg-[var(--panel-gray)] text-[var(--muted)] hover:text-[var(--ink)]"
                )}
              >
                {active && (
                  <SlidingTabIndicator
                    layoutId="flightInventoryStatusPill"
                    className="absolute inset-0 rounded-full bg-[var(--ink)]"
                  />
                )}
                <span className="relative z-10">
                  {status} ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredFlights.length === 0 ? (
        <div className="text-center py-14 space-y-3 border border-dashed border-[var(--rule)] rounded-none rounded-br-[18px]">
          <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] mx-auto flex items-center justify-center text-[var(--muted)]">
            <AirplaneIcon className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-[var(--ink)]">
            No matching flights found
          </p>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
            {normalizedQuery
              ? `No services match "${searchQuery.trim()}" under "${filter}".`
              : `There are currently no flights in "${filter}" status.`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedFlights.map((f, idx) => {
            const isSched = f.status === "Scheduled";
            const isCancelled = f.status === "Cancelled";
            const totalSeats = f.cabins.reduce((sum, c) => sum + (c.seatCount || 0), 0);
            const occupiedSeats = f.cabins.reduce(
              (sum, c) => sum + (c.bookedSeats || 0) + (c.heldSeats || 0),
              0
            );
            const remainingSeats = Math.max(0, totalSeats - occupiedSeats);
            const loadPct =
              totalSeats > 0 ? Math.min(100, Math.round((occupiedSeats / totalSeats) * 100)) : 0;
            const highLoad = loadPct >= 80;
            const crossesMidnight =
              Boolean(f.arrivalDateLocal) &&
              f.arrivalDateLocal !== f.departureDateLocal;

            return (
              <m.article
                key={f._id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: Math.min(idx * 0.02, 0.1),
                  ease: KINETIC_EASE,
                }}
                className="p-5 sm:p-6 rounded-none rounded-br-[20px] border border-[var(--rule)] hover:border-[var(--ink)] bg-white space-y-4 transition-colors duration-[180ms]"
              >
                {/* Header: Flight #, Route, Status & Action Controls */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 border-b border-[var(--rule)] pb-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-base font-extrabold text-[var(--ink)] tracking-tight tabular-nums">
                      {f.flightNumber}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                      <span>{f.departureAirportIata}</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                      <span>{f.arrivalAirportIata}</span>
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 text-[11px] font-bold rounded-full border",
                        isSched
                          ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]/40"
                          : isCancelled
                            ? "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]/40"
                            : "bg-[var(--panel-gray)] text-[var(--muted)] border-[var(--rule)]"
                      )}
                    >
                      {f.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onViewManifest(f)}
                      className={cn(
                        "inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold bg-[var(--panel-gray)] text-[var(--ink)] rounded-full hover:bg-[var(--rule)] transition-colors cursor-pointer",
                        TACTILE_BUTTON
                      )}
                    >
                      <UsersIcon className="w-3.5 h-3.5" />
                      <span>Manifest</span>
                    </button>
                    <button
                      type="button"
                      disabled={!isSched}
                      onClick={() => onOpenCabinEditor(f)}
                      className={cn(
                        "h-9 px-3.5 text-xs font-semibold bg-[var(--panel-gray)] text-[var(--ink)] rounded-full hover:bg-[var(--rule)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
                        TACTILE_BUTTON
                      )}
                    >
                      Cabins
                    </button>
                    <button
                      type="button"
                      disabled={!isSched}
                      onClick={() => handleOpenReschedule(f)}
                      className={cn(
                        "h-9 px-3.5 text-xs font-semibold bg-[var(--panel-gray)] text-[var(--ink)] rounded-full hover:bg-[var(--rule)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
                        TACTILE_BUTTON
                      )}
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      disabled={!isSched}
                      onClick={() => handleOpenCancel(f)}
                      className={cn(
                        "h-9 px-3.5 text-xs font-semibold text-[var(--status-alert)] border border-transparent hover:border-[var(--status-alert)]/40 hover:bg-[var(--status-alert-bg)] rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
                        TACTILE_BUTTON
                      )}
                    >
                      Cancel
                    </button>
                  </div>
                </div>

                {/* Middle Row: Local Timetable + Visual Seat Load Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[var(--ink)] tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <CalendarIcon className="w-4 h-4 text-[var(--muted)]" />
                      <span>{f.departureDateLocal}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                      <ClockIcon className="w-4 h-4" />
                      <span>
                        {f.departureTimeLocal} ({f.departureAirportIata}) —{" "}
                        {f.arrivalTimeLocal} ({f.arrivalAirportIata}
                        {crossesMidnight ? `, ${f.arrivalDateLocal}` : ""})
                      </span>
                    </span>
                  </div>

                  <div className="sm:min-w-[200px] space-y-1 tabular-nums">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--muted)]">
                        {remainingSeats} of {totalSeats} seats left
                      </span>
                      <span
                        className={cn(
                          "font-bold",
                          highLoad ? "text-[var(--terracotta)]" : "text-[var(--ink)]"
                        )}
                      >
                        {loadPct}% full
                      </span>
                    </div>
                    <div className="h-[3px] w-full bg-[var(--rule)] overflow-hidden">
                      <div
                        style={{ width: `${loadPct}%` }}
                        className={cn(
                          "h-full transition-[width] duration-300",
                          highLoad ? "bg-[var(--terracotta)]" : "bg-[var(--ink)]"
                        )}
                      />
                    </div>
                  </div>
                </div>

                {/* Bottom Row: Interactive Cabin Fare & Seat Chips */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {f.cabins.map((c) => {
                    const lowSeats = c.availableSeats <= 5;
                    return (
                      <button
                        key={c.cabinClass}
                        type="button"
                        disabled={!isSched}
                        onClick={() => onOpenCabinEditor(f)}
                        className={cn(
                          "text-left px-3 py-2 border border-[var(--rule)] bg-[var(--panel-gray)]/45 transition-colors tabular-nums",
                          isSched
                            ? "hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] cursor-pointer"
                            : "opacity-75 cursor-default"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[var(--ink)] truncate">
                            {CABIN_LABELS[c.cabinClass] || c.cabinClass}
                          </span>
                          <span className="font-bold text-[var(--ink)] shrink-0">
                            {formatPrice(c.price)}
                          </span>
                        </div>
                        <div
                          className={cn(
                            "text-[11px] mt-0.5 font-medium",
                            lowSeats ? "text-[var(--terracotta)]" : "text-[var(--muted)]"
                          )}
                        >
                          {c.availableSeats}/{c.seatCount} seats left
                        </div>
                      </button>
                    );
                  })}
                </div>
              </m.article>
            );
          })}

          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredFlights.length}
            pageSize={INVENTORY_PAGE_SIZE}
            itemLabel="flights"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      {/* Reschedule Flight Dialog (FLT-05 & GEN-06) */}
      <EditorialModal
        isOpen={isRescheduleOpen}
        title={`Reschedule Flight — ${activeFlight?.flightNumber ?? ""}`}
        subtitle="Enter each time in its airport's local timezone. UTC times recalculate automatically and passengers with confirmed bookings receive an in-app notification."
        maxWidthClass="max-w-lg"
        busy={isRescheduling}
        onClose={() => setIsRescheduleOpen(false)}
      >
        <form onSubmit={handleConfirmReschedule} className="space-y-4">
          <div>
            <label
              htmlFor="resched-dep-time"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              New Departure ({activeFlight?.departureAirportIata ?? "Origin"} Local Time)
            </label>
            <EditorialDateTimePicker
              id="resched-dep-time"
              label={`New Departure (${activeFlight?.departureAirportIata ?? "Origin"} Local)`}
              value={reschedDep}
              onChange={setReschedDep}
              disabled={isRescheduling}
            />
          </div>
          <div>
            <label
              htmlFor="resched-arr-time"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              New Arrival ({activeFlight?.arrivalAirportIata ?? "Destination"} Local Time)
            </label>
            <EditorialDateTimePicker
              id="resched-arr-time"
              label={`New Arrival (${activeFlight?.arrivalAirportIata ?? "Destination"} Local)`}
              value={reschedArr}
              onChange={setReschedArr}
              disabled={isRescheduling}
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--rule)]">
            <button
              type="button"
              disabled={isRescheduling}
              onClick={() => setIsRescheduleOpen(false)}
              className="h-10 px-4 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isRescheduling}
              className={cn(
                "h-10 px-6 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-semibold rounded-full inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer",
                TACTILE_BUTTON
              )}
            >
              {isRescheduling && <RestartIcon className="w-3.5 h-3.5 animate-spin" />}
              <span>{isRescheduling ? "Saving…" : "Save Timetable"}</span>
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* Cancel Flight Confirmation Dialog (FLT-06) */}
      <EditorialConfirmDialog
        isOpen={isCancelOpen}
        title={`Cancel Flight — ${activeFlight?.flightNumber ?? ""}`}
        icon={<DangerTriangleIcon className="w-5 h-5 text-[var(--status-alert)] shrink-0" />}
        description="Cancelling this flight permanently hides it from search, cancels all confirmed bookings with a 100% refund, releases pending seat holds, and sends an in-app notification to affected passengers."
        confirmLabel="Confirm Flight Cancellation"
        busyLabel="Cancelling…"
        cancelLabel="Keep Scheduled"
        tone="danger"
        busy={isCancelling}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
