"use client";

import { useEffect, useMemo, useState, ViewTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FlightSearchBar } from "@/components/flights/flight-search-bar";
import { FlightFilterSidebar } from "@/components/flights/flight-filter-sidebar";
import { FlightFilterDrawer } from "@/components/flights/flight-filter-drawer";
import { FlightSortTabs } from "@/components/flights/flight-sort-tabs";
import { SeatHoldBanner } from "@/components/flights/seat-hold-banner";
import { FlightsMobileFilterRail } from "@/components/flights/flights-mobile-filter-rail";
import {
  FlightsHeadlineRow,
  FlightsResultsList,
  OutboundSelectionStrip,
  UpcomingDeparturesSection,
} from "@/components/flights/flights-results-section";
import {
  useFlightHoldFlow,
  useFlightSearchFilterState,
} from "@/components/flights/use-flights-search-state";
import { CabinClass, Flight, FlightSearchParams, Airport } from "@/types/flights";
import { releaseFlightHold } from "@/lib/flight-bookings-api";
import {
  addIsoDays,
  buildFlightSearchQueryString,
  saveLastFlightSearch,
} from "@/lib/flight-search-persistence";
import { RouteWeatherData } from "@/lib/route-weather";

interface FlightsSearchClientProps {
  mode?: "explore" | "search";
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: "one-way" | "round-trip";
  passengers: number;
  adults?: number;
  childrenCount?: number;
  infants?: number;
  cabinClassParam?: CabinClass;
  searchKey: string;
  outboundFlights: Flight[];
  returnFlights: Flight[];
  upcomingFlights?: Flight[];
  alternateOutboundFlights?: Flight[];
  alternateReturnFlights?: Flight[];
  outboundWeather?: RouteWeatherData | null;
  returnWeather?: RouteWeatherData | null;
  airports?: Airport[];
}

export function FlightsSearchClient({
  mode = "search",
  origin,
  destination,
  departureDate,
  returnDate,
  tripType,
  passengers,
  adults = passengers,
  childrenCount = 0,
  infants = 0,
  cabinClassParam,
  searchKey,
  outboundFlights,
  returnFlights,
  upcomingFlights = [],
  alternateOutboundFlights = [],
  alternateReturnFlights = [],
  outboundWeather,
  returnWeather,
  airports,
}: FlightsSearchClientProps) {
  const router = useRouter();
  const isExploreMode = mode === "explore";
  const [editingSearch, setEditingSearch] = useState(isExploreMode);
  const [activeLeg, setActiveLeg] = useState<"outbound" | "return">("outbound");

  const hasReturnLeg = tripType === "round-trip";
  const dates = [departureDate, hasReturnLeg && returnDate].filter(Boolean).map((date) =>
    new Date(String(date)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
  ).join(" – ");
  const effectiveLeg = hasReturnLeg ? activeLeg : "outbound";
  const activeRouteWeather = effectiveLeg === "return" ? returnWeather : outboundWeather;

  const { activeHold, setActiveHold, selectedOutbound, setSelectedOutbound, isHoldingId, handleHoldSeats } =
    useFlightHoldFlow(
      hasReturnLeg,
      effectiveLeg,
      passengers,
      adults,
      childrenCount,
      infants,
      setActiveLeg
    );

  const compatibleReturnFlights = useMemo(() => {
    const outboundArrivalUtc = selectedOutbound?.flight.arrivalTimeUtc;
    if (!outboundArrivalUtc) return returnFlights;
    const outboundArrivalMs = new Date(outboundArrivalUtc).getTime();
    if (Number.isNaN(outboundArrivalMs)) return returnFlights;
    return returnFlights.filter((ret) => {
      if (!ret.departureTimeUtc) return true;
      const retDepartureMs = new Date(ret.departureTimeUtc).getTime();
      return Number.isNaN(retDepartureMs) || retDepartureMs > outboundArrivalMs;
    });
  }, [returnFlights, selectedOutbound]);

  const currentPoolFlights =
    effectiveLeg === "return" ? compatibleReturnFlights : outboundFlights;

  const {
    filters,
    setFilters,
    sortOption,
    setSortOption,
    isFilterDrawerOpen,
    setIsFilterDrawerOpen,
    priceBounds,
    filteredFlights,
    sortedFlights,
    sortMeta,
    handleResetFilters,
    activeFilterCount,
  } = useFlightSearchFilterState(currentPoolFlights, cabinClassParam);

  const activeUrlCabin =
    filters.selectedCabins.length === 1 ? filters.selectedCabins[0] : undefined;

  useEffect(() => {
    if (isExploreMode || !origin || !destination || origin === destination) {
      return;
    }
    const currentParams: Partial<FlightSearchParams> = {
      origin,
      destination,
      departureDate,
      returnDate: tripType === "round-trip" ? returnDate : undefined,
      tripType,
      passengers,
      adults,
      children: childrenCount,
      infants,
      cabinClass: activeUrlCabin,
    };
    saveLastFlightSearch(currentParams);

    if (window.location.pathname === "/flights") {
      const qs = buildFlightSearchQueryString(currentParams);
      const nextUrl = `/flights?${qs}`;
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    }
  }, [isExploreMode, origin, destination, departureDate, returnDate, tripType, passengers, adults, childrenCount, infants, activeUrlCabin]);

  const handleSearchSubmit = (newParams: FlightSearchParams) => {
    setEditingSearch(false);
    setSelectedOutbound(null);
    saveLastFlightSearch(newParams);
    const qs = buildFlightSearchQueryString(newParams);
    router.push(`/flights?${qs}`);
  };

  const handleSelectUpcomingRoute = (flight: Flight) => {
    const nextParams: FlightSearchParams = {
      origin: flight.departureAirportIata,
      destination: flight.arrivalAirportIata,
      departureDate: flight.departureDateLocal,
      tripType: "one-way",
      passengers,
      adults,
      children: childrenCount,
      infants,
      cabinClass: cabinClassParam,
    };
    saveLastFlightSearch(nextParams);
    const qs = buildFlightSearchQueryString(nextParams);
    router.push(`/flights?${qs}`);
  };

  const handleSelectAlternateDate = (isoDate: string) => {
    const isReturn = effectiveLeg === "return";
    const nextDeparture = isReturn ? departureDate : isoDate;
    const nextReturn =
      tripType === "round-trip"
        ? isReturn
          ? isoDate
          : returnDate && returnDate >= isoDate
            ? returnDate
            : addIsoDays(isoDate, 7)
        : undefined;
    const nextParams: FlightSearchParams = {
      origin,
      destination,
      departureDate: nextDeparture,
      returnDate: nextReturn,
      tripType,
      passengers,
      adults,
      children: childrenCount,
      infants,
      cabinClass: cabinClassParam,
    };
    saveLastFlightSearch(nextParams);
    const qs = buildFlightSearchQueryString(nextParams);
    router.push(`/flights?${qs}`);
  };

  return (
    <div className="flex-1 flex flex-col">
      <section className="relative z-30 bg-white border-b border-[var(--rule)] py-3 lg:py-4 px-4 sm:px-12 lg:px-[60px]">
        {!isExploreMode && (
          <button type="button" aria-expanded={editingSearch} aria-controls="flight-search-editor"
            onClick={() => setEditingSearch(!editingSearch)}
            className="flex w-full items-center justify-between gap-3 py-2 text-sm font-semibold lg:hidden">
            <span className="truncate">{origin} → {destination} · {dates}</span>
            <span className="shrink-0 underline underline-offset-4">{editingSearch ? "Close" : "Edit search"}</span>
          </button>
        )}
        <ViewTransition name="voya-search-console" share="vt-morph" default="none">
          <div id="flight-search-editor" className={`max-w-[1440px] mx-auto ${editingSearch || isExploreMode ? (isExploreMode ? "" : "mt-3 lg:mt-0") : "hidden lg:block"}`}>
            <FlightSearchBar
              key={searchKey}
              airports={airports}
              initialValues={{ origin, destination, departureDate, returnDate, tripType, passengers, adults, children: childrenCount, infants, cabinClass: cabinClassParam }}
              onSearch={handleSearchSubmit}
              travelersPlacement="bottom"
              className="border border-[var(--rule)]"
            />
          </div>
        </ViewTransition>
      </section>

      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-12 lg:px-[60px] pt-3 lg:pt-4 pb-28 sm:pb-20 tabular-nums">
        {isExploreMode ? (
          <UpcomingDeparturesSection
            flights={upcomingFlights}
            originFilter={origin || undefined}
            destinationFilter={destination || undefined}
            onSelectFlightRoute={handleSelectUpcomingRoute}
          />
        ) : (
          <>
            <FlightsHeadlineRow
              legOrigin={effectiveLeg === "return" ? destination : origin}
              legDestination={effectiveLeg === "return" ? origin : destination}
              flightCount={sortedFlights.length}
              outboundCount={outboundFlights.length}
              returnCount={compatibleReturnFlights.length}
              adults={adults}
              childrenCount={childrenCount}
              infants={infants}
              hasReturnLeg={hasReturnLeg}
              effectiveLeg={effectiveLeg}
              origin={origin}
              destination={destination}
              selectedOutbound={selectedOutbound}
              onSelectLeg={setActiveLeg}
            />

            {hasReturnLeg && selectedOutbound && effectiveLeg === "return" && (
              <OutboundSelectionStrip
                flight={selectedOutbound.flight}
                cabin={selectedOutbound.cabin}
                onClear={() => { setSelectedOutbound(null); setActiveLeg("outbound"); }}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-[60px] items-start">
              <aside className="hidden lg:block lg:col-span-3">
                <FlightFilterSidebar flights={currentPoolFlights} filters={filters} onFilterChange={setFilters} onReset={handleResetFilters} priceBounds={priceBounds} />
              </aside>

              <section className="lg:col-span-9 space-y-4 lg:min-h-[920px]">
                <FlightsMobileFilterRail
                  activeFilterCount={activeFilterCount}
                  filters={filters}
                  onOpenDrawer={() => setIsFilterDrawerOpen(true)}
                  onToggleTimeSlot={(slot) => setFilters((prev) => ({ ...prev, timeOfDay: prev.timeOfDay.includes(slot) ? prev.timeOfDay.filter((t) => t !== slot) : [...prev.timeOfDay, slot] }))}
                />

                <FlightSortTabs currentSort={sortOption} onSortChange={setSortOption} lowestPrice={sortMeta.lowestPrice} shortestDurationFormatted={sortMeta.shortestDurationFormatted} earliestTime={sortMeta.earliestTime} />

                <FlightsResultsList
                  flights={sortedFlights}
                  airports={airports}
                  routeWeather={activeRouteWeather}
                  selectedCabins={filters.selectedCabins}
                  travelerCounts={{ adults, children: childrenCount, infants }}
                  onSelectHold={handleHoldSeats}
                  onResetFilters={handleResetFilters}
                  holdButtonLabel={
                    hasReturnLeg
                      ? effectiveLeg === "outbound"
                        ? "Select Outbound"
                        : selectedOutbound
                          ? "Hold Round-Trip"
                          : "Select Outbound First"
                      : "Hold Seats"
                  }
                  isHoldingId={isHoldingId}
                  totalAvailableFlights={currentPoolFlights.length}
                  alternateFlights={
                    effectiveLeg === "return"
                      ? alternateReturnFlights
                      : alternateOutboundFlights
                  }
                  onSelectAlternateDate={handleSelectAlternateDate}
                />
              </section>
            </div>
          </>
        )}
      </main>

      <SeatHoldBanner
        holdSession={activeHold}
        onExpire={() => {
          setActiveHold(null);
          toast.info("Seat hold expired. Select a flight to reserve again.", { id: "flight-hold-status" });
          router.refresh();
        }}
        onDismiss={async () => {
          const holdToRelease = activeHold;
          if (!holdToRelease) return;
          if (holdToRelease.holdId.startsWith("hold-")) {
            setActiveHold(null);
            return;
          }
          try {
            await releaseFlightHold(holdToRelease.holdId);
            setActiveHold(null);
            toast.success("Seat hold released", { id: "flight-hold-status" });
            router.refresh();
          } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to release seat hold", { id: "flight-hold-status" });
          }
        }}
        onProceed={() => setActiveHold(null)}
      />

      <FlightFilterDrawer
        isOpen={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        flights={currentPoolFlights}
        filters={filters}
        onFilterChange={setFilters}
        onReset={handleResetFilters}
        priceBounds={priceBounds}
        filteredCount={filteredFlights.length}
      />
    </div>
  );
}
