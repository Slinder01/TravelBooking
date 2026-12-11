"use client";

import Link from "next/link";
import { m } from "motion/react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  RestartIcon,
} from "@/components/ui/icons";
import { FlightCard } from "@/components/flights/flight-card";
import { getAirportCity } from "@/lib/airports-data";
import { RouteWeatherData } from "@/lib/route-weather";
import { Airport, CabinClass, Flight } from "@/types/flights";
import { cn, formatCurrency } from "@/lib/utils";

export function FlightsHeadlineRow({
  legOrigin,
  legDestination,
  flightCount,
  outboundCount,
  returnCount,
  passengers,
  hasReturnLeg,
  effectiveLeg,
  origin,
  destination,
  selectedOutbound,
  onSelectLeg,
  onPreviewBoardingPass,
}: {
  legOrigin: string;
  legDestination: string;
  flightCount: number;
  outboundCount?: number;
  returnCount?: number;
  passengers: number;
  hasReturnLeg: boolean;
  effectiveLeg: "outbound" | "return";
  origin: string;
  destination: string;
  selectedOutbound?: { flight: Flight; cabin: CabinClass } | null;
  onSelectLeg: (leg: "outbound" | "return") => void;
  onPreviewBoardingPass?: () => void;
}) {
  const outboundSelectedCabin = selectedOutbound
    ? selectedOutbound.flight.cabins.find(
        (c) => c.cabinClass === selectedOutbound.cabin
      )
    : undefined;
  const outboundLegPrice =
    outboundSelectedCabin?.price ?? selectedOutbound?.flight.cheapestPrice;

  const legTabs: Array<{
    id: "outbound" | "return";
    stepLabel: string;
    from: string;
    to: string;
    count: number | undefined;
    selectedFlight: { flight: Flight; cabin: CabinClass } | null | undefined;
    selectedPrice: number | undefined;
  }> = [
    {
      id: "outbound",
      stepLabel: "01 · Outbound",
      from: origin,
      to: destination,
      count: outboundCount,
      selectedFlight: selectedOutbound,
      selectedPrice: outboundLegPrice,
    },
    {
      id: "return",
      stepLabel: "02 · Return",
      from: destination,
      to: origin,
      count: returnCount,
      selectedFlight: null,
      selectedPrice: undefined,
    },
  ];

  return (
    <>
      <div className="mb-6 sm:mb-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2.5 sm:gap-3 text-sm font-medium text-[var(--ink)] group transition-colors"
        >
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] group-hover:bg-[var(--panel-gray)] flex items-center justify-center transition-colors duration-300">
            <ArrowLeftIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-300 group-hover:-translate-x-0.5" />
          </span>
          <span className="text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors duration-300 text-xs sm:text-sm">
            Back to Explore
          </span>
        </Link>

        {onPreviewBoardingPass && (
          <button
            type="button"
            onClick={onPreviewBoardingPass}
            className="text-xs sm:text-sm font-medium text-[var(--ink)] underline underline-offset-4 hover:text-[var(--terracotta)] transition-colors cursor-pointer"
          >
            Preview boarding pass
          </button>
        )}
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 sm:gap-6 pb-6 sm:pb-8 mb-8 sm:mb-10 border-b border-[var(--rule)]">
        <div>
          <h1 className="text-[clamp(28px,5.5vw,56px)] font-bold leading-[0.95] tracking-[-0.02em] text-[var(--ink)]">
            {getAirportCity(legOrigin)} to {getAirportCity(legDestination)}
          </h1>
          <p className="text-sm sm:text-[16px] text-[var(--muted)] mt-2.5 sm:mt-3 tabular-nums">
            {`${flightCount} ${flightCount === 1 ? "flight" : "flights"} · ${passengers} ${passengers === 1 ? "traveler" : "travelers"}`}
          </p>
        </div>

        {hasReturnLeg && (
          <div
            role="tablist"
            aria-label="Flight direction"
            className="grid grid-cols-2 w-full md:w-[430px] lg:w-[468px] border border-[var(--rule)] bg-white divide-x divide-[var(--rule)] rounded-none rounded-br-[20px] overflow-hidden tabular-nums flex-shrink-0"
          >
            {legTabs.map((tab) => {
              const isSelected = effectiveLeg === tab.id;
              const isConfirmed = Boolean(tab.selectedFlight);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectLeg(tab.id)}
                  className={cn(
                    "relative px-3 sm:px-4 py-3 text-left transition-colors duration-200 cursor-pointer flex flex-col justify-between gap-1.5 rounded-none focus:outline-none focus-visible:bg-[var(--panel-gray)]",
                    isSelected
                      ? "bg-[var(--panel-gray)]/60"
                      : "bg-white hover:bg-[var(--panel-gray)]/30"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span
                      className={cn(
                        "text-[11px] font-semibold tracking-tight",
                        isSelected ? "text-[var(--ink)]" : "text-[var(--muted)]"
                      )}
                    >
                      {tab.stepLabel}
                    </span>
                    {isConfirmed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--status-confirmed)]">
                        <CheckIcon className="w-3.5 h-3.5" />
                        <span>Selected</span>
                      </span>
                    ) : (
                      tab.count !== undefined && (
                        <span className="text-[11px] text-[var(--muted)]">
                          {tab.count} {tab.count === 1 ? "flight" : "flights"}
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex items-baseline justify-between gap-2 w-full">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-sm sm:text-[15px] tracking-[-0.01em]",
                        isSelected
                          ? "font-bold text-[var(--ink)]"
                          : "font-semibold text-[var(--ink)]/80"
                      )}
                    >
                      <span>{tab.from}</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                      <span>{tab.to}</span>
                    </span>

                    {tab.selectedFlight && (
                      <span className="text-[11px] font-bold text-[var(--ink)] flex-shrink-0">
                        {tab.selectedPrice !== undefined ? (
                          <>
                            <span className="hidden sm:inline">
                              {tab.selectedFlight.flight.flightNumber} ·{" "}
                            </span>
                            {formatCurrency(tab.selectedPrice * passengers)}
                          </>
                        ) : (
                          tab.selectedFlight.flight.flightNumber
                        )}
                      </span>
                    )}
                  </div>

                  {isSelected && (
                    <m.div
                      layoutId="roundTripLegActiveRule"
                      transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--ink)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export function OutboundSelectionStrip({
  flight,
  cabin,
  onClear,
}: {
  flight: Flight;
  cabin: CabinClass;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center justify-between p-3.5 bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none rounded-br-[15px] mb-6 text-xs font-semibold text-[var(--ink)]">
      <div className="flex items-center gap-2">
        <span className="text-[var(--muted)]">Outbound:</span>
        <span>{flight.flightNumber}</span>
        <span>•</span>
        <span>{cabin}</span>
        <span>•</span>
        <span>{flight.departureTimeLocal}</span>
      </div>
      <button
        type="button"
        onClick={onClear}
        className="text-[var(--terracotta)] hover:underline cursor-pointer"
      >
        Change Outbound
      </button>
    </div>
  );
}

export function FlightsResultsList({
  flights,
  airports,
  routeWeather,
  selectedCabins,
  onSelectHold,
  onResetFilters,
  holdButtonLabel,
  isHoldingId,
  totalAvailableFlights,
}: {
  flights: Flight[];
  airports?: Airport[];
  routeWeather?: RouteWeatherData | null;
  selectedCabins: CabinClass[];
  onSelectHold: (flight: Flight, cabin: CabinClass) => void;
  onResetFilters: () => void;
  holdButtonLabel?: string;
  isHoldingId?: string | null;
  totalAvailableFlights?: number;
}) {
  if (flights.length === 0) {
    const hasDepartures = totalAvailableFlights !== undefined ? totalAvailableFlights > 0 : false;
    return (
      <div className="w-full bg-white rounded-none rounded-br-[25px] p-8 sm:p-12 border border-[var(--rule)] text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] mx-auto flex items-center justify-center text-[var(--ink)]">
          <RestartIcon className="w-5 h-5" />
        </div>
        <h3 className="text-xl font-bold tracking-[-0.01em] text-[var(--ink)]">
          {hasDepartures ? "No flights match your filters" : "No departures scheduled for this date"}
        </h3>
        <p className="text-sm text-[var(--muted)] max-w-sm mx-auto">
          {hasDepartures
            ? "Adjust your fare ceiling, airline selections, or departure window to view all departures on this route."
            : "There are currently no direct flights scheduled for the selected hubs and travel date. Try selecting another departure date."}
        </p>
        {hasDepartures && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-[var(--ink)] text-white text-sm font-bold hover:bg-[#303131] transition-colors cursor-pointer"
          >
            Reset all filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {flights.map((flight) => (
        <FlightCard
          key={flight._id}
          flight={flight}
          airports={airports}
          routeWeather={routeWeather}
          preferredCabins={selectedCabins}
          onSelectHold={onSelectHold}
          holdButtonLabel={holdButtonLabel}
          isHolding={isHoldingId === flight._id}
        />
      ))}
    </div>
  );
}
