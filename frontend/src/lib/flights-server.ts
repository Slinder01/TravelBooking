import { getAirportCity } from "@/lib/airports-data";
import {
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
  adults?: number;
  children?: number;
  infants?: number;
}

export async function fetchFlightsForSearch({
  origin,
  destination,
  departureDate,
  returnDate,
  tripType,
  passengers,
  adults,
  children,
  infants,
}: SearchFlightsQuery): Promise<{
  unavailable?: boolean;
  outboundFlights: Flight[];
  returnFlights: Flight[];
}> {
  const backendBase = process.env.BACKEND_URL || "http://localhost:3001";
  const query = new URLSearchParams({
    origin,
    destination,
    departureDate,
    passengers: String(passengers),
    ...(adults !== undefined ? { adults: String(adults) } : {}),
    ...(children !== undefined ? { children: String(children) } : {}),
    ...(infants !== undefined ? { infants: String(infants) } : {}),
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
    // Keep outages distinct from a successful search with no matching flights.
  }
  return { unavailable: true, outboundFlights: [], returnFlights: [] };
}

export async function fetchUpcomingFlightsServer(params?: {
  origin?: string;
  destination?: string;
  limit?: number;
  passengers?: number;
}): Promise<{ unavailable?: boolean; flights: Flight[] }> {
  const backendBase = process.env.BACKEND_URL || "http://localhost:3001";
  const query = new URLSearchParams();
  if (params?.origin) query.set("origin", params.origin);
  if (params?.destination) query.set("destination", params.destination);
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.passengers) query.set("passengers", String(params.passengers));

  const qs = query.toString();
  try {
    const res = await fetch(
      `${backendBase}/api/flights/upcoming${qs ? `?${qs}` : ""}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      if (res.status >= 400 && res.status < 500) {
        return { flights: [] };
      }
      throw new Error(`Upcoming flights responded with status ${res.status}`);
    }
    const data = await res.json();
    if (Array.isArray(data)) {
      return {
        flights: data.map((item: RawBackendFlight) => mapBackendFlight(item)),
      };
    }
    return { flights: [] };
  } catch {
    return { unavailable: true, flights: [] };
  }
}

export async function fetchFlightByIdServer(id: string): Promise<FlightDetail | null> {
  if (!id || typeof id !== "string") {
    return null;
  }

  if (id.startsWith("fallback-")) {
    return null;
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
