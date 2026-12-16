"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FilterState } from "@/components/flights/flight-filter-sidebar";
import { FlightSortOption } from "@/components/flights/flight-sort-tabs";
import { computePriceBounds, computeSortMeta, filterFlights, sortFlights } from "@/lib/flights-search-utils";
import { acquireSeatHold, createHoldSessionFromRecord, handleHoldError } from "@/lib/flight-bookings-api";
import { toBackendCabinClass } from "@/lib/flights";
import { CabinClass, Flight, FlightHoldSession } from "@/types/flights";

export function useFlightHoldFlow(
  hasReturnLeg: boolean,
  effectiveLeg: "outbound" | "return",
  passengers: number,
  adults: number,
  childrenCount: number,
  infants: number,
  setActiveLeg: (leg: "outbound" | "return") => void
) {
  const router = useRouter();
  const [activeHold, setActiveHold] = useState<FlightHoldSession | null>(null);
  const [selectedOutbound, setSelectedOutbound] = useState<{ flight: Flight; cabin: CabinClass } | null>(null);
  const [isHoldingId, setIsHoldingId] = useState<string | null>(null);

  const handleHoldSeats = async (flight: Flight, cabin: CabinClass) => {
    if (flight._id.startsWith("fallback-")) {
      toast.info("Live booking requires connection to the reservation service", {
        id: "flight-hold-status",
      });
      return;
    }
    if (hasReturnLeg && effectiveLeg === "outbound") {
      setSelectedOutbound({ flight, cabin });
      setActiveLeg("return");
      toast.success(`Outbound ${flight.flightNumber} selected. Choose your return flight.`, {
        id: "flight-hold-status",
      });
      return;
    }
    if (hasReturnLeg && effectiveLeg === "return" && !selectedOutbound) {
      toast.info("Select your outbound flight first", {
        id: "flight-hold-status",
      });
      setActiveLeg("outbound");
      return;
    }

    try {
      setIsHoldingId(flight._id);
      const outbound = selectedOutbound?.flight || flight;
      const outboundCabin = selectedOutbound?.cabin || cabin;
      const retFlight = selectedOutbound ? flight : undefined;
      const retCabin = selectedOutbound ? cabin : undefined;

      const booking = await acquireSeatHold({
        flightId: outbound._id,
        cabinClass: toBackendCabinClass(outboundCabin),
        passengerCount: passengers,
        adults,
        children: childrenCount,
        infants,
        ...(retFlight ? { returnFlightId: retFlight._id, returnCabinClass: toBackendCabinClass(retCabin!) } : {}),
      });

      setActiveHold(createHoldSessionFromRecord(booking, outbound, outboundCabin, passengers, retFlight, retCabin));
      toast.success("Seats reserved for 10 minutes", {
        id: "flight-hold-status",
      });
    } catch (err) {
      handleHoldError(err, router, window.location.pathname + window.location.search);
    } finally {
      setIsHoldingId(null);
    }
  };

  return { activeHold, setActiveHold, selectedOutbound, setSelectedOutbound, isHoldingId, handleHoldSeats };
}

export function useFlightSearchFilterState(currentPoolFlights: Flight[], cabinClassParam?: CabinClass) {
  const [filters, setFilters] = useState<FilterState>({
    selectedAirlines: [],
    selectedCabins: cabinClassParam ? [cabinClassParam] : [],
    minPrice: null,
    maxPrice: null,
    timeOfDay: [],
  });
  const [sortOption, setSortOption] = useState<FlightSortOption>("cheapest");
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  const priceBounds = useMemo(
    () => computePriceBounds(currentPoolFlights),
    [currentPoolFlights]
  );
  const effectiveMaxPrice =
    filters.maxPrice !== null ? Math.min(Math.max(filters.maxPrice, priceBounds.min), priceBounds.max) : priceBounds.max;
  const effectiveMinPrice =
    filters.minPrice !== null ? Math.min(Math.max(filters.minPrice, priceBounds.min), effectiveMaxPrice) : priceBounds.min;

  const filteredFlights = useMemo(
    () => filterFlights(currentPoolFlights, filters, effectiveMinPrice, effectiveMaxPrice),
    [currentPoolFlights, filters, effectiveMinPrice, effectiveMaxPrice]
  );
  const sortedFlights = useMemo(
    () => sortFlights(filteredFlights, sortOption, filters.selectedCabins),
    [filteredFlights, sortOption, filters.selectedCabins]
  );
  const sortMeta = useMemo(
    () => computeSortMeta(filteredFlights, filters.selectedCabins),
    [filteredFlights, filters.selectedCabins]
  );

  const handleResetFilters = () =>
    setFilters({
      selectedAirlines: [],
      selectedCabins: [],
      minPrice: null,
      maxPrice: null,
      timeOfDay: [],
    });

  const activeFilterCount =
    filters.selectedAirlines.length +
    filters.selectedCabins.length +
    (effectiveMinPrice > priceBounds.min ? 1 : 0) +
    (effectiveMaxPrice < priceBounds.max ? 1 : 0) +
    filters.timeOfDay.length;

  return {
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
  };
}
