import { FlightSortOption } from "@/components/flights/flight-sort-tabs";
import { Airport, CabinClass, Flight } from "@/types/flights";
import { formatMinutes } from "@/lib/utils";

export interface FilterState {
  selectedAirlines: string[];
  selectedCabins: CabinClass[];
  minPrice: number | null;
  maxPrice: number | null;
  timeOfDay: ("morning" | "afternoon" | "evening")[];
}

export function getEffectiveFlightPrice(
  flight: Flight,
  selectedCabins?: CabinClass[]
): number {
  if (selectedCabins && selectedCabins.length > 0) {
    const selectedSet = new Set(selectedCabins);
    const matchingAvailable = flight.cabins.filter(
      (c) => selectedSet.has(c.cabinClass) && c.availableSeats > 0 && c.price > 0
    );
    if (matchingAvailable.length > 0) {
      return Math.min(...matchingAvailable.map((c) => c.price));
    }
    const matchingAny = flight.cabins.filter(
      (c) => selectedSet.has(c.cabinClass) && c.price > 0
    );
    if (matchingAny.length > 0) {
      return Math.min(...matchingAny.map((c) => c.price));
    }
  }
  return flight.cheapestPrice || 0;
}

export function computePriceBounds(
  flights: Flight[],
  selectedCabins?: CabinClass[]
): { min: number; max: number } {
  if (flights.length === 0) return { min: 100, max: 3000 };
  const prices = flights.flatMap((flight) => flight.cabins
    .filter((c) => c.availableSeats > 0 && c.price > 0 &&
      (!selectedCabins?.length || selectedCabins.includes(c.cabinClass)))
    .map((c) => c.price));
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : { min: 0, max: 0 };
}

function matchesDepartureSlot(
  departureTimeLocal: string,
  slots: ("morning" | "afternoon" | "evening")[]
): boolean {
  const hour = parseInt(departureTimeLocal.split(":")[0], 10);
  return slots.some((slot) => {
    if (slot === "morning") return hour >= 6 && hour < 12;
    if (slot === "afternoon") return hour >= 12 && hour < 18;
    return hour >= 18 || hour < 6;
  });
}

export function filterFlights(
  flights: Flight[],
  filters: FilterState,
  effectiveMinPrice: number,
  effectiveMaxPrice: number
): Flight[] {
  const selectedAirlinesSet = new Set(filters.selectedAirlines);
  const selectedCabinsSet = new Set(filters.selectedCabins);

  return flights.filter((flight) => {
    if (selectedAirlinesSet.size > 0) {
      const matchesAirline =
        selectedAirlinesSet.has(flight.airlineName) ||
        (flight.airlineIata && selectedAirlinesSet.has(flight.airlineIata));
      if (!matchesAirline) return false;
    }

    if (filters.timeOfDay.length > 0) {
      if (!matchesDepartureSlot(flight.departureTimeLocal, filters.timeOfDay)) return false;
    }

    return true;
  }).flatMap((flight) => {
    const cabins = flight.cabins.filter((c) =>
      c.availableSeats > 0 && (!selectedCabinsSet.size || selectedCabinsSet.has(c.cabinClass)) &&
      c.price >= effectiveMinPrice && c.price <= effectiveMaxPrice);
    if (!cabins.length) return [];
    const cheapest = cabins.reduce((a, b) => a.price <= b.price ? a : b);
    return [{ ...flight, cabins, cheapestCabin: cheapest.cabinClass, cheapestPrice: cheapest.price }];
  });
}

export function sortFlights(
  flights: Flight[],
  sortOption: FlightSortOption,
  selectedCabins?: CabinClass[]
): Flight[] {
  const list = [...flights];
  if (sortOption === "cheapest") {
    list.sort(
      (a, b) =>
        getEffectiveFlightPrice(a, selectedCabins) -
        getEffectiveFlightPrice(b, selectedCabins)
    );
  } else if (sortOption === "fastest") {
    list.sort((a, b) => (a.durationMinutes || 0) - (b.durationMinutes || 0));
  } else {
    list.sort((a, b) => a.departureTimeLocal.localeCompare(b.departureTimeLocal));
  }
  return list;
}

export function computeSortMeta(filteredFlights: Flight[], selectedCabins?: CabinClass[]) {
  if (filteredFlights.length === 0) return {};
  const prices = filteredFlights
    .map((f) => getEffectiveFlightPrice(f, selectedCabins))
    .filter((p) => p > 0);
  const durations = filteredFlights.map((f) => f.durationMinutes || 0).filter((d) => d > 0);
  const times = filteredFlights.map((f) => f.departureTimeLocal).sort();

  return {
    lowestPrice: prices.length > 0 ? Math.min(...prices) : undefined,
    shortestDurationFormatted:
      durations.length > 0 ? formatMinutes(Math.min(...durations)) : undefined,
    earliestTime: times.length > 0 ? times[0] : undefined,
  };
}

export function filterAirportsByQuery(airports: Airport[], query: string): Airport[] {
  const q = query.toLowerCase().trim();
  if (!q) return airports;
  return airports.filter(
    (a) =>
      a.iataCode.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.country.toLowerCase().includes(q)
  );
}

export function resolvePreviewAirport(
  filteredAirports: Airport[],
  availableAirports: Airport[],
  selectedIata: string,
  hoveredIata: string | null
): Airport | undefined {
  if (hoveredIata) {
    const hoveredMatch = filteredAirports.find((a) => a.iataCode === hoveredIata);
    if (hoveredMatch) return hoveredMatch;
  }
  return (
    filteredAirports.find((a) => a.iataCode === selectedIata) ||
    filteredAirports[0] ||
    availableAirports.find((a) => a.iataCode === selectedIata)
  );
}
