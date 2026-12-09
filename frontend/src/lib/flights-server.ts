import { getAirportCity } from "@/lib/airports-data";
import {
  getFallbackFlightDetail,
  getFallbackFlights,
  mapBackendFlight,
  mapBackendFlightDetail,
  RawBackendFlight,
  RawFlightDetail,
} from "@/lib/flights";
import { Flight, FlightDetail } from "@/types/flights";

export { getAirportCity };

export interface SearchFlightsQuery {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: "one-way" | "round-trip";
  passengers: number;
}

export async function fetchFlightsForSearch({
  origin,
  destination,
  departureDate,
  returnDate,
  tripType,
  passengers,
}: SearchFlightsQuery): Promise<{
  outboundFlights: Flight[];
  returnFlights: Flight[];
}> {
  const backendBase = process.env.BACKEND_URL || "http://localhost:3001";
  const query = new URLSearchParams({
    origin,
    destination,
    departureDate,
    passengers: String(passengers),
  });

  if (returnDate && tripType === "round-trip") {
    query.set("returnDate", returnDate);
  }

  try {
    const res = await fetch(`${backendBase}/api/flights/search?${query.toString()}`, {
      cache: "no-store",
    });

    if (!res.ok) {
      if (res.status >= 400 && res.status < 500) {
        return {
          outboundFlights: [],
          returnFlights: [],
        };
      }
      throw new Error(`Flight search responded with status ${res.status}`);
    }

    const data = await res.json();

    if (Array.isArray(data)) {
      const mapped = data.map((item: RawBackendFlight) => mapBackendFlight(item));
      return {
        outboundFlights: mapped,
        returnFlights: [],
      };
    }

    if (data && typeof data === "object" && (data.outbound || data.return)) {
      const outbound = (data.outbound || []).map((item: RawBackendFlight) => mapBackendFlight(item));
      const ret = (data.return || []).map((item: RawBackendFlight) => mapBackendFlight(item));
      return {
        outboundFlights: outbound,
        returnFlights: tripType === "round-trip" ? ret : [],
      };
    }
  } catch {
    // Fall back to curated schedules when the local API server is unreachable.
  }

  return {
    outboundFlights: getFallbackFlights(origin, destination, departureDate, false),
    returnFlights:
      tripType === "round-trip"
        ? getFallbackFlights(origin, destination, returnDate || departureDate, true)
        : [],
  };
}

export async function fetchFlightByIdServer(id: string): Promise<FlightDetail | null> {
  if (!id || typeof id !== "string") {
    return null;
  }

  if (id.startsWith("fallback-")) {
    return getFallbackFlightDetail(id);
  }

  const backendBase = process.env.BACKEND_URL || "http://localhost:3001";
  try {
    const res = await fetch(`${backendBase}/api/flights/${encodeURIComponent(id)}`, {
      cache: "no-store",
    });

    if (!res.ok) {
      return null;
    }

    const data: RawFlightDetail = await res.json();
    if (!data || (!data._id && !data.id)) {
      return null;
    }

    return mapBackendFlightDetail(data);
  } catch {
    return null;
  }
}
