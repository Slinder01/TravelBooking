"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FlightDetail } from "@/types/flights";
import { CABIN_LABELS } from "@/lib/flights";
import { cancelFlight, updateFlightSchedule } from "@/lib/moderator-airline-api";
import { EditorialDateTimePicker } from "@/components/ui/editorial-time-picker";
import { EditorialConfirmDialog, EditorialModal } from "@/components/ui/micro-interactions";
import { AirplaneIcon, ClockIcon, UsersIcon } from "@/components/ui/icons";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { useCurrency } from "@/components/providers/currency-provider";

const INVENTORY_PAGE_SIZE = 10;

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

  const filteredFlights = flights.filter((f) => {
    if (filter === "All") return true;
    return f.status === filter;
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
    setReschedDep(flight.departureDateLocal && flight.departureTimeLocal ? `${flight.departureDateLocal}T${flight.departureTimeLocal.slice(0, 5)}` : "");
    setReschedArr(arrDate && flight.arrivalTimeLocal ? `${arrDate}T${flight.arrivalTimeLocal.slice(0, 5)}` : "");
    setIsRescheduleOpen(true);
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFlight) return;
    if (!reschedDep || !reschedArr) {
      toast.error("Please select both departure and arrival date and time");
      return;
    }
    setIsRescheduling(true);
    const res = await updateFlightSchedule(activeFlight._id, {
      departureTimeLocal: normalizeLocalTime(reschedDep),
      arrivalTimeLocal: normalizeLocalTime(reschedArr),
    });
    setIsRescheduling(false);
    if (res.success && res.flight) {
      toast.success(`Flight ${activeFlight.flightNumber} rescheduled`);
      onFlightsUpdated(flights.map((f) => (f._id === activeFlight._id ? res.flight! : f)));
      setIsRescheduleOpen(false);
    } else {
      toast.error(res.error || "Failed to reschedule flight");
    }
  };

  const handleOpenCancel = (flight: FlightDetail) => {
    setActiveFlight(flight);
    setIsCancelOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!activeFlight) return;
    setIsCancelling(true);
    const res = await cancelFlight(activeFlight._id);
    setIsCancelling(false);
    if (res.success && res.flight) {
      toast.success(`Flight ${activeFlight.flightNumber} cancelled`);
      onFlightsUpdated(flights.map((f) => (f._id === activeFlight._id ? res.flight! : f)));
      setIsCancelOpen(false);
    } else {
      toast.error(res.error || "Failed to cancel flight");
    }
  };

  return (
    <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      {/* Header and status filter pills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="text-base font-bold text-[var(--ink)]">Flight Operations & Inventory</h2>
          <p className="text-xs text-[var(--muted)]">Active services, cabin allocations, and flight statuses for {airlineName}.</p>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {["All", "Scheduled", "Cancelled", "Departed"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setFilter(s);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${filter === s ? "bg-[var(--ink)] text-white" : "bg-[var(--panel-gray)] text-[var(--muted)] hover:text-[var(--ink)]"}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filteredFlights.length === 0 ? (
        <div className="text-center py-12 space-y-2">
          <AirplaneIcon className="w-8 h-8 text-[var(--muted)] mx-auto" />
          <p className="text-xs font-medium text-[var(--muted)]">No flights found under &quot;{filter}&quot; filter.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedFlights.map((f) => {
            const isSched = f.status === "Scheduled";
            return (
              <div key={f._id} className="p-4 sm:p-5 rounded-none rounded-br-[18px] border border-[var(--rule)] bg-white space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--rule)] pb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-[var(--ink)] tracking-tight">{f.flightNumber}</span>
                    <span className="text-xs font-semibold text-[var(--ink)]">{f.departureAirportIata} → {f.arrivalAirportIata}</span>
                    <span className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full border ${isSched ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]" : "bg-[var(--panel-gray)] text-[var(--muted)] border-[var(--rule)]"}`}>
                      {f.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => onViewManifest(f)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--panel-gray)] text-[var(--ink)] rounded-full hover:bg-[var(--rule)] transition-colors">
                      <UsersIcon className="w-3.5 h-3.5" />
                      <span>Manifest</span>
                    </button>
                    <button type="button" disabled={!isSched} onClick={() => onOpenCabinEditor(f)} className="px-3 py-1.5 text-xs font-semibold bg-[var(--panel-gray)] text-[var(--ink)] rounded-full hover:bg-[var(--rule)] transition-colors disabled:opacity-40">
                      Cabins
                    </button>
                    <button type="button" disabled={!isSched} onClick={() => handleOpenReschedule(f)} className="px-3 py-1.5 text-xs font-semibold bg-[var(--panel-gray)] text-[var(--ink)] rounded-full hover:bg-[var(--rule)] transition-colors disabled:opacity-40">
                      Reschedule
                    </button>
                    <button type="button" disabled={!isSched} onClick={() => handleOpenCancel(f)} className="px-3 py-1.5 text-xs font-semibold text-[var(--status-alert)] hover:bg-[var(--status-alert-bg)] rounded-full transition-colors disabled:opacity-40">
                      Cancel
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[var(--muted)]">
                    <ClockIcon className="w-3.5 h-3.5" />
                    <span className="tabular-nums font-medium">{f.departureDateLocal} · {f.departureTimeLocal} — {f.arrivalTimeLocal}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {f.cabins.map((c) => (
                      <span key={c.cabinClass} className="px-2 py-0.5 text-[10px] font-medium bg-[var(--panel-gray)] text-[var(--ink)] rounded-none tabular-nums">
                        {CABIN_LABELS[c.cabinClass] || c.cabinClass}: {c.availableSeats}/{c.seatCount} ({formatPrice(c.price)})
                      </span>
                    ))}
                  </div>
                </div>
              </div>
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

      {/* Reschedule Flight Dialog */}
      <EditorialModal
        isOpen={isRescheduleOpen}
        title={`Reschedule Flight — ${activeFlight?.flightNumber ?? ""}`}
        subtitle="Adjust scheduled departure and arrival local times. Recalculates UTC timetable automatically."
        maxWidthClass="max-w-lg"
        busy={isRescheduling}
        onClose={() => setIsRescheduleOpen(false)}
      >
        <form onSubmit={handleConfirmReschedule} className="space-y-4">
          <div>
            <label htmlFor="resched-dep-time" className="block text-xs font-semibold text-[var(--muted)] mb-1">New Departure Date &amp; Time</label>
            <EditorialDateTimePicker
              id="resched-dep-time"
              label="New Departure Date & Time"
              value={reschedDep}
              onChange={setReschedDep}
              disabled={isRescheduling}
            />
          </div>
          <div>
            <label htmlFor="resched-arr-time" className="block text-xs font-semibold text-[var(--muted)] mb-1">New Arrival Date &amp; Time</label>
            <EditorialDateTimePicker
              id="resched-arr-time"
              label="New Arrival Date & Time"
              value={reschedArr}
              onChange={setReschedArr}
              disabled={isRescheduling}
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--rule)]">
            <button type="button" disabled={isRescheduling} onClick={() => setIsRescheduleOpen(false)} className="px-4 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={isRescheduling} className="px-6 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50 cursor-pointer">
              {isRescheduling ? "Rescheduling..." : "Save New Schedule"}
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* Cancel Flight Confirmation Dialog */}
      <EditorialConfirmDialog
        isOpen={isCancelOpen}
        title={`Cancel Flight — ${activeFlight?.flightNumber ?? ""}`}
        description="Are you sure you want to cancel this scheduled service? Cancelling will prevent any further reservations and mark the flight as permanently Cancelled."
        confirmLabel="Confirm Flight Cancellation"
        busyLabel="Cancelling..."
        cancelLabel="Keep Scheduled"
        tone="danger"
        busy={isCancelling}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
