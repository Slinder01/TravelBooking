"use client";

import { useEffect, useState, ViewTransition } from "react";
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
} from "@/components/flights/flights-results-section";
import {
  useFlightHoldFlow,
  useFlightSearchFilterState,
} from "@/components/flights/use-flights-search-state";
import { CabinClass, Flight, FlightSearchParams, Airport } from "@/types/flights";
import { releaseFlightHold } from "@/lib/flight-bookings-api";
import {
  buildFlightSearchQueryString,
  saveLastFlightSearch,
} from "@/lib/flight-search-persistence";
import { RouteWeatherData } from "@/lib/route-weather";

interface FlightsSearchClientProps {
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
  outboundWeather?: RouteWeatherData | null;
  returnWeather?: RouteWeatherData | null;
  airports?: Airport[];
}

export function FlightsSearchClient({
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
  outboundWeather,
  returnWeather,
  airports,
}: FlightsSearchClientProps) {
  const router = useRouter();
  const [activeLeg, setActiveLeg] = useState<"outbound" | "return">("outbound");

  const hasReturnLeg = tripType === "round-trip";
  const effectiveLeg = hasReturnLeg ? activeLeg : "outbound";
  const currentPoolFlights = effectiveLeg === "return" ? returnFlights : outboundFlights;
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

  useEffect(() => {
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
      cabinClass: cabinClassParam,
    };
    saveLastFlightSearch(currentParams);

    if (window.location.pathname === "/flights" && !window.location.search) {
      const qs = buildFlightSearchQueryString(currentParams);
      window.history.replaceState(null, "", `/flights?${qs}`);
    }
  }, [origin, destination, departureDate, returnDate, tripType, passengers, adults, childrenCount, infants, cabinClassParam]);

  const handleSearchSubmit = (newParams: FlightSearchParams) => {
    setSelectedOutbound(null);
    saveLastFlightSearch(newParams);
    const qs = buildFlightSearchQueryString(newParams);
    router.push(`/flights?${qs}`);
  };

  return (
    <div className="flex-1 flex flex-col">
      <section className="relative z-30 bg-white border-b border-[var(--rule)] py-4 sm:py-6 px-4 sm:px-12 lg:px-[60px]">
        <ViewTransition name="voya-search-console" share="vt-morph" default="none">
          <div className="max-w-[1440px] mx-auto">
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

      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-12 lg:px-[60px] pt-6 sm:pt-8 pb-28 sm:pb-20 tabular-nums">
        <FlightsHeadlineRow
          legOrigin={effectiveLeg === "return" ? destination : origin}
          legDestination={effectiveLeg === "return" ? origin : destination}
          flightCount={sortedFlights.length}
          outboundCount={outboundFlights.length}
          returnCount={returnFlights.length}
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

          <section className="lg:col-span-9 space-y-6 lg:min-h-[920px]">
            <FlightsMobileFilterRail
              activeFilterCount={activeFilterCount}
              filters={filters}
              onOpenDrawer={() => setIsFilterDrawerOpen(true)}
              onToggleDirect={() => setFilters((prev) => ({ ...prev, directOnly: !prev.directOnly }))}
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
            />
          </section>
        </div>
      </main>

      <SeatHoldBanner
        holdSession={activeHold}
        onExpire={() => {
          setActiveHold(null);
          toast.info("Seat hold expired. Select a flight to reserve again.");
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
            toast.success("Seat hold released");
            router.refresh();
          } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to release seat hold");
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
