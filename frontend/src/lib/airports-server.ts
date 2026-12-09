import { OFFICIAL_AIRPORTS, resolveAirportImageUrl } from "@/lib/airports-data";
import { Airport } from "@/types/flights";

interface RawBackendAirport {
  iataCode?: string;
  name?: string;
  city?: string;
  country?: string;
  timeZone?: string;
  timezone?: string;
  imageUrl?: string;
}

export async function fetchAirportsServer(): Promise<Airport[]> {
  const backendBase = process.env.BACKEND_URL || "http://localhost:3001";
  try {
    const res = await fetch(`${backendBase}/api/airports`, {
      cache: "no-store",
    });

    if (!res.ok) {
      return OFFICIAL_AIRPORTS;
    }

    const data: RawBackendAirport[] = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      return OFFICIAL_AIRPORTS;
    }

    return data
      .filter((item): item is RawBackendAirport & { iataCode: string } => Boolean(item.iataCode))
      .map((item) => ({
        iataCode: item.iataCode.toUpperCase(),
        name: item.name || item.iataCode,
        city: item.city || item.iataCode,
        country: item.country || "",
        timezone: item.timeZone || item.timezone || "UTC",
        imageUrl: resolveAirportImageUrl(item.iataCode, item.imageUrl),
      }));
  } catch {
    return OFFICIAL_AIRPORTS;
  }
}
