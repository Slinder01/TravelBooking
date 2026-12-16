"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useLenis } from "lenis/react";
import { m } from "motion/react";
import {
  AirplaneIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
  RestartIcon,
} from "@/components/ui/icons";
import { FlightCard } from "@/components/flights/flight-card";
import { PaginationControls } from "@/components/ui/pagination-controls";

const SEARCH_RESULTS_PAGE_SIZE = 10;
import { getAirportCity } from "@/lib/airports-data";
import { calculateGroupFare, formatTravelerSummary } from "@/lib/flight-search-persistence";
import { RouteWeatherData } from "@/lib/route-weather";
import { Airport, CabinClass, Flight } from "@/types/flights";
import { cn, formatMinutes } from "@/lib/utils";
import { useCurrency } from "@/components/providers/currency-provider";

function formatShortIsoDate(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function FlightsHeadlineRow({
  legOrigin,
  legDestination,
  flightCount,
  outboundCount,
  returnCount,
  adults = 1,
  childrenCount = 0,
  infants = 0,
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
  adults?: number;
  childrenCount?: number;
  infants?: number;
  hasReturnLeg: boolean;
  effectiveLeg: "outbound" | "return";
  origin: string;
  destination: string;
  selectedOutbound?: { flight: Flight; cabin: CabinClass } | null;
  onSelectLeg: (leg: "outbound" | "return") => void;
  onPreviewBoardingPass?: () => void;
}) {
  const { formatPrice } = useCurrency();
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
      <div className="mb-3 flex items-center justify-between gap-4">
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

        <div className="flex items-center gap-4">
          <Link
            href="/flights?browse=all"
            className="text-xs sm:text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] underline underline-offset-4 transition-colors"
          >
            All departures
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
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 mb-4 lg:mb-5 border-b border-[var(--rule)]">
        <div>
          <h1 className="text-[clamp(28px,5.5vw,56px)] font-bold leading-[0.95] tracking-[-0.02em] text-[var(--ink)]">
            {getAirportCity(legOrigin)} to {getAirportCity(legDestination)}
          </h1>
          <p className="text-sm sm:text-[16px] text-[var(--muted)] mt-2 tabular-nums">
            {`${flightCount} ${flightCount === 1 ? "flight" : "flights"} · ${formatTravelerSummary({ adults, children: childrenCount, infants })}`}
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
                            {formatPrice(
                              calculateGroupFare(tab.selectedPrice, {
                                adults,
                                children: childrenCount,
                                infants,
                              }).totalFare
                            )}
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
  travelerCounts,
  onSelectHold,
  onResetFilters,
  holdButtonLabel,
  isHoldingId,
  totalAvailableFlights,
  alternateFlights,
  onSelectAlternateDate,
}: {
  flights: Flight[];
  airports?: Airport[];
  routeWeather?: RouteWeatherData | null;
  selectedCabins: CabinClass[];
  travelerCounts?: { adults: number; children: number; infants: number };
  onSelectHold: (flight: Flight, cabin: CabinClass) => void;
  onResetFilters: () => void;
  holdButtonLabel?: string;
  isHoldingId?: string | null;
  totalAvailableFlights?: number;
  alternateFlights?: Flight[];
  onSelectAlternateDate?: (isoDate: string) => void;
}) {
  const { formatPrice } = useCurrency();
  const lenis = useLenis();
  const listTopRef = useRef<HTMLDivElement>(null);
  const resultsKey = flights.map((f) => f._id).join("|");
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: resultsKey,
    page: 1,
  });

  const activePage = pageState.key === resultsKey ? pageState.page : 1;
  const totalPages = Math.max(1, Math.ceil(flights.length / SEARCH_RESULTS_PAGE_SIZE));
  const safePage = Math.min(activePage, totalPages);
  const paginatedFlights = flights.slice(
    (safePage - 1) * SEARCH_RESULTS_PAGE_SIZE,
    safePage * SEARCH_RESULTS_PAGE_SIZE
  );

  const handlePageChange = (nextPage: number) => {
    setPageState({ key: resultsKey, page: nextPage });
    const target = listTopRef.current;
    if (target) {
      if (lenis) {
        lenis.scrollTo(target, { offset: -80 });
      } else {
        const top = target.getBoundingClientRect().top + window.scrollY - 80;
        window.scrollTo({ top: Math.max(0, top) });
      }
    }
  };

  if (flights.length === 0) {
    const hasDepartures = totalAvailableFlights !== undefined ? totalAvailableFlights > 0 : false;
    const alternateDateOptions = !hasDepartures && alternateFlights && alternateFlights.length > 0
      ? Array.from(
          alternateFlights.reduce((map, f) => {
            const existing = map.get(f.departureDateLocal);
            const price = f.cheapestPrice ?? 0;
            if (!existing || (price > 0 && (existing.minPrice === 0 || price < existing.minPrice))) {
              map.set(f.departureDateLocal, { date: f.departureDateLocal, minPrice: price });
            }
            return map;
          }, new Map<string, { date: string; minPrice: number }>()).values()
        )
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 5)
      : [];

    return (
      <div className="w-full bg-white rounded-none rounded-br-[25px] p-8 sm:p-12 border border-[var(--rule)] text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] mx-auto flex items-center justify-center text-[var(--ink)]">
          {hasDepartures ? (
            <RestartIcon className="w-5 h-5" />
          ) : (
            <CalendarIcon className="w-5 h-5" />
          )}
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-bold tracking-[-0.01em] text-[var(--ink)]">
            {hasDepartures
              ? "No flights match your filters"
              : "No departures scheduled for this date"}
          </h3>
          <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
            {hasDepartures
              ? "Adjust your fare ceiling, airline selections, or departure window to view all departures on this route."
              : alternateDateOptions.length > 0
                ? "Flights on this route operate on other upcoming dates. Select a date below to view schedules."
                : "There are no scheduled direct departures for this route on the selected date. Try another date or browse all upcoming departures."}
          </p>
        </div>

        {hasDepartures ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-[var(--ink)] text-white text-sm font-bold hover:bg-[#303131] transition-colors cursor-pointer"
          >
            Reset all filters
          </button>
        ) : (
          <div className="space-y-4 pt-1">
            {alternateDateOptions.length > 0 && onSelectAlternateDate && (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {alternateDateOptions.map((opt) => (
                  <button
                    key={opt.date}
                    type="button"
                    onClick={() => onSelectAlternateDate(opt.date)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 border border-[var(--rule)] bg-[var(--panel-gray)]/60 hover:border-[var(--ink)] hover:bg-[var(--ink)] hover:text-white text-[var(--ink)] text-xs font-semibold transition-colors cursor-pointer tabular-nums"
                  >
                    <span>{formatShortIsoDate(opt.date)}</span>
                    {opt.minPrice > 0 && (
                      <span className="opacity-70">· from {formatPrice(opt.minPrice)}</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div>
              <Link
                href="/flights?browse=all"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs sm:text-sm font-semibold text-[var(--ink)] transition-colors"
              >
                <span>Browse all upcoming departures</span>
                <ArrowUpRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={listTopRef} className="space-y-5 scroll-mt-24">
      {paginatedFlights.map((flight) => (
        <FlightCard
          key={[flight._id, ...flight.cabins.map((c) => c.cabinClass)].join(":")}
          flight={flight}
          airports={airports}
          routeWeather={routeWeather}
          preferredCabins={selectedCabins.length && flight.cheapestCabin ? [flight.cheapestCabin] : undefined}
          travelerCounts={travelerCounts}
          onSelectHold={onSelectHold}
          holdButtonLabel={holdButtonLabel}
          isHolding={isHoldingId === flight._id}
        />
      ))}

      <PaginationControls
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={flights.length}
        pageSize={SEARCH_RESULTS_PAGE_SIZE}
        itemLabel="flights"
        onPageChange={handlePageChange}
      />
    </div>
  );
}

export function UpcomingDeparturesSection({
  flights,
  originFilter,
  destinationFilter,
  onSelectFlightRoute,
}: {
  flights: Flight[];
  originFilter?: string;
  destinationFilter?: string;
  onSelectFlightRoute: (flight: Flight) => void;
}) {
  const { formatPrice } = useCurrency();

  const heading = destinationFilter
    ? `Flights to ${getAirportCity(destinationFilter)}`
    : originFilter
      ? `Flights from ${getAirportCity(originFilter)}`
      : "Upcoming Departures";

  const subtitle = destinationFilter
    ? "Choose a departure airport above or select an upcoming flight below."
    : originFilter
      ? "Choose a destination airport above or select an upcoming flight below."
      : "Choose your route above, or start from a scheduled departure below.";

  const hasSingleHubFilter = Boolean(originFilter || destinationFilter);

  return (
    <div className="space-y-6">
      <div className="mb-3 flex items-center justify-between gap-4">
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

        {hasSingleHubFilter && (
          <Link
            href="/flights?browse=all"
            className="text-xs sm:text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] underline underline-offset-4 transition-colors"
          >
            Show all routes
          </Link>
        )}
      </div>

      <div className="pb-4 border-b border-[var(--rule)] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(28px,5vw,52px)] font-bold leading-[0.95] tracking-[-0.02em] text-[var(--ink)]">
            {heading}
          </h1>
          <p className="text-sm sm:text-[15px] text-[var(--muted)] mt-2">
            {subtitle}
          </p>
        </div>
        {flights.length > 0 && (
          <span className="text-xs font-medium text-[var(--muted)] tabular-nums shrink-0">
            {flights.length} {flights.length === 1 ? "schedule" : "schedules"} available
          </span>
        )}
      </div>

      {flights.length === 0 ? (
        <div className="w-full bg-white rounded-none rounded-br-[25px] p-8 sm:p-12 border border-[var(--rule)] text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] mx-auto flex items-center justify-center text-[var(--ink)]">
            <AirplaneIcon className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold tracking-[-0.01em] text-[var(--ink)]">
            {hasSingleHubFilter
              ? "No upcoming departures for this hub"
              : "No upcoming departures scheduled yet"}
          </h2>
          <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
            {hasSingleHubFilter
              ? "Try another airport in the search bar above or view all upcoming routes."
              : "Use the search console above to check specific dates and routes."}
          </p>
          {hasSingleHubFilter && (
            <Link
              href="/flights?browse=all"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[var(--ink)] text-white text-xs sm:text-sm font-bold hover:bg-[#303131] transition-colors"
            >
              <span>View all upcoming departures</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {flights.map((flight) => {
            const totalSeats = flight.cabins.reduce(
              (sum, c) => sum + Math.max(0, c.availableSeats),
              0
            );
            return (
              <button
                key={flight._id}
                type="button"
                onClick={() => onSelectFlightRoute(flight)}
                className="group text-left bg-white border border-[var(--rule)] hover:border-[var(--ink)] rounded-none rounded-br-[25px] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                    <span className="font-medium truncate">
                      {flight.airlineName} · {flight.flightNumber}
                    </span>
                    <span className="font-semibold text-[var(--ink)] shrink-0">
                      {formatShortIsoDate(flight.departureDateLocal)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-lg sm:text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                        <span className="truncate">{getAirportCity(flight.departureAirportIata)}</span>
                        <ArrowRightIcon className="w-4 h-4 text-[var(--muted)] shrink-0" />
                        <span className="truncate">{getAirportCity(flight.arrivalAirportIata)}</span>
                      </div>
                      <div className="text-xs text-[var(--muted)] mt-1 tabular-nums">
                        {flight.departureAirportIata} {flight.departureTimeLocal} – {flight.arrivalAirportIata} {flight.arrivalTimeLocal} · {formatMinutes(flight.durationMinutes)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--rule)] flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-[var(--muted)]">From</div>
                    <div className="text-lg font-bold text-[var(--ink)] tracking-[-0.01em] tabular-nums">
                      {flight.cheapestPrice ? formatPrice(flight.cheapestPrice) : "Check fares"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                    <span className="text-[var(--muted)] font-normal">
                      {totalSeats} {totalSeats === 1 ? "seat" : "seats"}
                    </span>
                    <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] group-hover:bg-[var(--ink)] group-hover:text-white flex items-center justify-center transition-colors">
                      <ArrowUpRightIcon className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
