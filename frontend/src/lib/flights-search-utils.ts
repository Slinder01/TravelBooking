import { FlightSortOption } from "@/components/flights/flight-sort-tabs";
import { FilterState } from "@/components/flights/flight-filter-groups";
import { Airport, Flight } from "@/types/flights";
import { formatMinutes } from "@/lib/utils";

export function computePriceBounds(flights: Flight[]): { min: number; max: number } {
  if (flights.length === 0) return { min: 100, max: 3000 };
  const prices = flights.map((f) => f.cheapestPrice || 250);
  return { min: Math.min(...prices), max: Math.max(...prices) };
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
    if (flight.cheapestPrice !== undefined) {
      if (flight.cheapestPrice < effectiveMinPrice) return false;
      if (flight.cheapestPrice > effectiveMaxPrice) return false;
    }

    if (selectedAirlinesSet.size > 0) {
      const matchesAirline =
        selectedAirlinesSet.has(flight.airlineName) ||
        (flight.airlineIata && selectedAirlinesSet.has(flight.airlineIata));
      if (!matchesAirline) return false;
    }

    if (selectedCabinsSet.size > 0) {
      const hasMatchingCabin = flight.cabins.some(
        (c) => selectedCabinsSet.has(c.cabinClass) && c.availableSeats > 0
      );
      if (!hasMatchingCabin) return false;
    }

    if (filters.timeOfDay.length > 0) {
      if (!matchesDepartureSlot(flight.departureTimeLocal, filters.timeOfDay)) return false;
    }

    return true;
  });
}

export function sortFlights(flights: Flight[], sortOption: FlightSortOption): Flight[] {
  const list = [...flights];
  if (sortOption === "cheapest") {
    list.sort((a, b) => (a.cheapestPrice || 0) - (b.cheapestPrice || 0));
  } else if (sortOption === "fastest") {
    list.sort((a, b) => (a.durationMinutes || 0) - (b.durationMinutes || 0));
  } else {
    list.sort((a, b) => a.departureTimeLocal.localeCompare(b.departureTimeLocal));
  }
  return list;
}

export function computeSortMeta(filteredFlights: Flight[]) {
  if (filteredFlights.length === 0) return {};
  const prices = filteredFlights.map((f) => f.cheapestPrice || 0).filter((p) => p > 0);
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
