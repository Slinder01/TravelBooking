"use client";

import { m } from "motion/react";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import {
  AirplaneIcon,
  CompassIcon,
  PlusIcon,
  RestartIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { KINETIC_EASE, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { AirlineRecord, FlightDetail } from "@/types/flights";
import { cn } from "@/lib/utils";

interface WorkspaceHeaderProps {
  airline: AirlineRecord | null;
  airlines: AirlineRecord[];
  isAdmin: boolean;
  isSwitching: boolean;
  onSwitchAirline: (id: string) => void;
  onOpenDialog: () => void;
}

export function WorkspaceHeader({
  airline,
  airlines,
  isAdmin,
  isSwitching,
  onSwitchAirline,
  onOpenDialog,
}: WorkspaceHeaderProps) {
  const airlineOptions: VoyaSelectOption[] = airlines.map((a) => ({
    value: a._id,
    label: `${a.name} (${a.iataCode})`,
    sublabel: a.country,
  }));

  return (
    <header className="border-b border-[var(--ink)] pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
            Airline Operations
          </span>
          {airline && (
            <span className="px-2 py-0.5 text-[11px] font-bold bg-[var(--ink)] text-white rounded-none tabular-nums">
              {airline.iataCode}
            </span>
          )}
          {airline && (
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                airline.isActive
                  ? "border-[var(--status-confirmed)]/35 bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"
                  : "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--status-hold)]"
              )}
            >
              {airline.isActive ? "Active Carrier" : "Inactive"}
            </span>
          )}
          {isAdmin && (
            <span className="inline-flex items-center rounded-full border border-[var(--rule)] bg-[var(--panel-gray)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
              Administrator
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 min-w-0">
          {airline ? (
            <AirlineLogo
              airlineName={airline.name}
              iataCode={airline.iataCode}
              logoUrl={airline.logoUrl}
              className="w-14 h-14 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none rounded-br-[14px] flex items-center justify-center shrink-0">
              <AirplaneIcon className="w-6 h-6 text-[var(--muted)]" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.06] text-[var(--ink)] truncate">
              {airline ? airline.name : "Airline Management"}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-1.5">
              {airline
                ? `${airline.country} · Schedule flights, manage cabin inventory, baggage terms, and passenger manifests.`
                : "Configure carrier profile, flight schedules, and passenger manifests."}
            </p>
          </div>
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 w-full lg:w-auto shrink-0">
          {airlines.length > 0 && (
            <div
              className={cn(
                "min-w-[260px] transition-opacity duration-150",
                isSwitching && "pointer-events-none opacity-65"
              )}
            >
              <span className="flex items-center justify-between text-xs font-semibold text-[var(--muted)] mb-1.5">
                <span>Active Carrier</span>
                {isSwitching && (
                  <span className="inline-flex items-center gap-1 text-[var(--ink)]">
                    <RestartIcon className="w-3 h-3 animate-spin" />
                    <span>Loading…</span>
                  </span>
                )}
              </span>
              <HotelSelectDropdown
                ariaLabel="Switch Active Airline"
                value={airline?._id || ""}
                options={airlineOptions}
                onChange={(val) => {
                  if (!isSwitching) onSwitchAirline(val);
                }}
                placeholder="Select airline"
              />
            </div>
          )}
          <button
            type="button"
            onClick={onOpenDialog}
            className={cn(
              "h-11 px-5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0",
              TACTILE_BUTTON
            )}
          >
            <PlusIcon className="w-4 h-4" />
            <span>New Airline</span>
          </button>
        </div>
      )}
    </header>
  );
}

export function AirlineKpiStrip({
  airline,
  flights,
}: {
  airline: AirlineRecord;
  flights: FlightDetail[];
}) {
  const { formatPrice } = useCurrency();

  const scheduledFlights = flights.filter((f) => f.status === "Scheduled");
  const routeSet = new Set(
    scheduledFlights.map((f) => `${f.departureAirportIata}-${f.arrivalAirportIata}`)
  );

  let totalCapacity = 0;
  let totalOccupied = 0;
  let totalCabins = 0;
  let minFare: number | null = null;

  for (const flight of scheduledFlights) {
    for (const cabin of flight.cabins) {
      totalCabins += 1;
      totalCapacity += cabin.seatCount || 0;
      totalOccupied += (cabin.bookedSeats || 0) + (cabin.heldSeats || 0);
      if (cabin.price > 0 && (minFare === null || cabin.price < minFare)) {
        minFare = cabin.price;
      }
    }
  }

  const occupancyPct =
    totalCapacity > 0 ? Math.min(100, Math.round((totalOccupied / totalCapacity) * 100)) : 0;
  const highLoad = occupancyPct >= 80;

  return (
    <m.section
      key={airline._id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: KINETIC_EASE }}
      aria-label="Airline summary metrics"
      className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--rule)] divide-y lg:divide-y-0 divide-x divide-[var(--rule)] bg-white"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
          <span>Scheduled Flights</span>
          <AirplaneIcon className="w-4 h-4 text-[var(--ink)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {scheduledFlights.length}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
          {flights.length} total {flights.length === 1 ? "service" : "services"} on record
        </p>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
          <span>Active Routes</span>
          <CompassIcon className="w-4 h-4 text-[var(--status-confirmed)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {routeSet.size}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)] truncate">
          {airline.country} carrier network
        </p>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
          <span>Seat Occupancy</span>
          <UsersIcon
            className={cn(
              "w-4 h-4",
              highLoad ? "text-[var(--terracotta)]" : "text-[var(--ink)]"
            )}
          />
        </div>
        <div className="mt-2 flex items-baseline gap-2 tabular-nums">
          <p className="text-3xl font-bold tracking-tight text-[var(--ink)]">
            {occupancyPct}%
          </p>
          <span className="text-xs font-medium text-[var(--muted)]">
            {totalOccupied}/{totalCapacity} seats
          </span>
        </div>
        <div className="mt-2 h-[3px] w-full bg-[var(--rule)] overflow-hidden">
          <m.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: occupancyPct / 100 }}
            transition={{ duration: 0.35, ease: KINETIC_EASE }}
            style={{ transformOrigin: "left center" }}
            className={cn(
              "h-full w-full",
              highLoad ? "bg-[var(--terracotta)]" : "bg-[var(--ink)]"
            )}
          />
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
          <span>Starting Fare</span>
          <TicketIcon className="w-4 h-4 text-[var(--ink)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {minFare !== null ? formatPrice(minFare) : "—"}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
          Across {totalCabins} scheduled cabin {totalCabins === 1 ? "tier" : "tiers"}
        </p>
      </div>
    </m.section>
  );
}
