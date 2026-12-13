import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";

export interface SupportedGateway {
  iataCode: string;
  city: string;
  country: string;
  airportName: string;
  timezone: string;
  imageUrl?: string;
  lat: number;
  lng: number;
  region: string;
  hasCuratedStays?: boolean;
}

const GATEWAY_COORDS: Record<
  string,
  { lat: number; lng: number; region: string; hasCuratedStays?: boolean }
> = {
  CAI: { lat: 30.1219, lng: 31.4056, region: "North Africa", hasCuratedStays: true },
  LXR: { lat: 25.671, lng: 32.7066, region: "Upper Egypt", hasCuratedStays: true },
  DXB: { lat: 25.2532, lng: 55.3657, region: "Middle East" },
  RUH: { lat: 24.9576, lng: 46.6988, region: "Middle East" },
  LHR: { lat: 51.47, lng: -0.4543, region: "Western Europe" },
  CDG: { lat: 49.0097, lng: 2.5479, region: "Western Europe" },
  FRA: { lat: 50.0379, lng: 8.5622, region: "Central Europe" },
  JFK: { lat: 40.6413, lng: -73.7781, region: "North America" },
  HND: { lat: 35.5494, lng: 139.7798, region: "East Asia" },
};

export const SUPPORTED_GATEWAYS: SupportedGateway[] = OFFICIAL_AIRPORTS.map((a) => {
  const geo = GATEWAY_COORDS[a.iataCode] ?? { lat: 30.0, lng: 31.2, region: "Global" };
  return {
    iataCode: a.iataCode,
    city: a.city,
    country: a.country,
    airportName: a.name,
    timezone: a.timezone,
    imageUrl: a.imageUrl,
    lat: geo.lat,
    lng: geo.lng,
    region: geo.region,
    hasCuratedStays: geo.hasCuratedStays,
  };
});

/** Primary intercontinental & domestic route corridors displayed as 3D geodesic arcs. */
export const NETWORK_CORRIDORS: Array<[string, string]> = [
  ["CAI", "DXB"],
  ["CAI", "LXR"],
  ["CAI", "RUH"],
  ["CAI", "LHR"],
  ["CAI", "CDG"],
  ["CAI", "FRA"],
  ["LHR", "JFK"],
  ["CDG", "JFK"],
  ["DXB", "HND"],
  ["FRA", "HND"],
  ["DXB", "LHR"],
  ["RUH", "DXB"],
];
