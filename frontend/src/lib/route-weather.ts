import { connection } from "next/server";

export interface RouteWeatherData {
  originIata: string;
  destinationIata: string;
  departureDate: string;
  /** 48 hourly local temperatures (°C) covering departureDate (0..23) and departureDate+1 (24..47). */
  originHourlyC: number[];
  destinationHourlyC: number[];
  source: "forecast" | "typical";
}

export interface FlightTemperatureDelta {
  depTempC: number;
  arrTempC: number;
  deltaC: number;
  depColor: string;
  arrColor: string;
  isTypical: boolean;
}

const THERMAL_STOPS: [number, [number, number, number]][] = [
  [4, [46, 97, 113]],    // Glacier mineral blue (#2e6171) — cold
  [14, [78, 132, 148]],  // Sea blue (#4e8494) — cool
  [21, [176, 146, 114]], // Warm limestone sand (#b09272) — mild
  [27, [188, 113, 85]],  // DESIGN.md terracotta (#bc7155) — warm
  [35, [158, 76, 48]],   // Deep desert terracotta (#9e4c30) — hot
];

function toHex(n: number): string {
  return Math.round(n).toString(16).padStart(2, "0");
}

/**
 * Maps any temperature (°C) smoothly onto Voya's mineral thermal palette
 * (glacier sea-blue -> warm sand -> terracotta), avoiding neon or generic weather hues.
 */
export function getThermalColor(tempC: number): string {
  if (tempC <= THERMAL_STOPS[0][0]) {
    const [r, g, b] = THERMAL_STOPS[0][1];
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
  const last = THERMAL_STOPS[THERMAL_STOPS.length - 1];
  if (tempC >= last[0]) {
    const [r, g, b] = last[1];
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  for (let i = 0; i < THERMAL_STOPS.length - 1; i++) {
    const [t0, c0] = THERMAL_STOPS[i];
    const [t1, c1] = THERMAL_STOPS[i + 1];
    if (tempC >= t0 && tempC <= t1) {
      const f = (tempC - t0) / (t1 - t0);
      const r = c0[0] + (c1[0] - c0[0]) * f;
      const g = c0[1] + (c1[1] - c0[1]) * f;
      const b = c0[2] + (c1[2] - c0[2]) * f;
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }
  }
  return "#8e8e95";
}

interface AirportClimateProfile {
  lat: number;
  lng: number;
  /** Monthly [low°C, high°C] historical baselines (Jan = 0 .. Dec = 11) for dates > 15 days ahead. */
  monthlyC: [number, number][];
}

const AIRPORT_CLIMATE_BY_IATA: Record<string, AirportClimateProfile> = {
  CAI: {
    lat: 30.1219,
    lng: 31.4056,
    monthlyC: [[9, 19], [10, 20], [12, 23], [15, 28], [18, 32], [21, 34], [22, 35], [22, 35], [21, 33], [18, 30], [14, 25], [10, 20]],
  },
  DXB: {
    lat: 25.2532,
    lng: 55.3657,
    monthlyC: [[14, 24], [15, 25], [18, 28], [21, 33], [25, 38], [28, 40], [30, 41], [31, 41], [28, 39], [24, 35], [20, 31], [16, 26]],
  },
  LHR: {
    lat: 51.47,
    lng: -0.4543,
    monthlyC: [[2, 8], [2, 8], [4, 11], [6, 14], [9, 18], [12, 21], [14, 23], [14, 23], [11, 20], [8, 15], [5, 11], [3, 8]],
  },
  JFK: {
    lat: 40.6413,
    lng: -73.7781,
    monthlyC: [[-3, 4], [-2, 5], [2, 10], [7, 16], [12, 21], [17, 26], [20, 29], [20, 28], [16, 24], [10, 18], [5, 12], [0, 7]],
  },
  CDG: {
    lat: 49.0097,
    lng: 2.5479,
    monthlyC: [[2, 7], [2, 8], [5, 12], [7, 16], [11, 20], [14, 23], [16, 25], [15, 25], [12, 21], [9, 16], [5, 11], [3, 8]],
  },
  FRA: {
    lat: 50.0379,
    lng: 8.5622,
    monthlyC: [[-1, 4], [0, 6], [3, 11], [6, 16], [10, 20], [13, 23], [15, 25], [14, 25], [11, 20], [7, 14], [3, 8], [0, 5]],
  },
  BER: {
    lat: 52.3667,
    lng: 13.5033,
    monthlyC: [[-2, 3], [-1, 5], [1, 9], [5, 15], [9, 20], [12, 23], [14, 25], [14, 24], [10, 19], [6, 13], [2, 7], [-1, 4]],
  },
  HND: {
    lat: 35.5494,
    lng: 139.7798,
    monthlyC: [[2, 10], [3, 10], [6, 14], [11, 19], [15, 23], [19, 25], [23, 29], [24, 31], [21, 27], [15, 22], [10, 17], [5, 12]],
  },
  RUH: {
    lat: 24.9576,
    lng: 46.6988,
    monthlyC: [[9, 20], [11, 23], [15, 28], [20, 33], [26, 39], [28, 43], [29, 44], [29, 43], [26, 40], [21, 35], [15, 28], [10, 22]],
  },
};

const WEATHER_TIMEOUT_MS = 1200;
const FORECAST_HORIZON_DAYS = 15;

function addDaysIso(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

function buildDiurnal48h(profile: AirportClimateProfile, monthIndex: number): number[] {
  const [lowC, highC] = profile.monthlyC[monthIndex] ?? [15, 25];
  const mid = (lowC + highC) / 2;
  const amp = (highC - lowC) / 2;

  // Smooth natural diurnal curve: coolest near 05:00 local, warmest near 15:00 local
  return Array.from({ length: 48 }, (_, idx) => {
    const hour = idx % 24;
    const rad = ((hour - 15) / 24) * Math.PI * 2;
    return Math.round(mid + amp * Math.cos(rad));
  });
}

function buildSeasonalRouteWeather(
  originIata: string,
  destinationIata: string,
  departureDate: string,
  originProfile: AirportClimateProfile,
  destProfile: AirportClimateProfile
): RouteWeatherData {
  const monthNum = parseInt(departureDate.split("-")[1] || "1", 10);
  const monthIdx = Math.min(11, Math.max(0, (Number.isNaN(monthNum) ? 1 : monthNum) - 1));

  return {
    originIata,
    destinationIata,
    departureDate,
    originHourlyC: buildDiurnal48h(originProfile, monthIdx),
    destinationHourlyC: buildDiurnal48h(destProfile, monthIdx),
    source: "typical",
  };
}

/**
 * Fetches hourly local temperatures for origin & destination in ONE batched Open-Meteo call
 * (cached 30 min, 1.2s fault-tolerant timeout). Automatically uses historical seasonal curves
 * for dates beyond the 15-day forecast window and degrades silently to null on network failure.
 */
export async function fetchRouteWeatherServer(
  origin: string,
  destination: string,
  departureDate: string
): Promise<RouteWeatherData | null> {
  const originIata = origin.trim().toUpperCase();
  const destinationIata = destination.trim().toUpperCase();
  const originProfile = AIRPORT_CLIMATE_BY_IATA[originIata];
  const destProfile = AIRPORT_CLIMATE_BY_IATA[destinationIata];

  if (!originProfile || !destProfile || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    return null;
  }

  // Opt out of Next.js 16 runtime/prefetch prerender stage before reading current clock time.
  await connection();

  const todayUtc = new Date();
  const todayStartMs = Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate());
  const targetMs = Date.parse(`${departureDate}T00:00:00Z`);
  const daysAhead = Math.round((targetMs - todayStartMs) / 86_400_000);

  if (daysAhead < 0 || daysAhead > FORECAST_HORIZON_DAYS) {
    return buildSeasonalRouteWeather(originIata, destinationIata, departureDate, originProfile, destProfile);
  }

  const endDate = addDaysIso(departureDate, 1);
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${originProfile.lat},${destProfile.lat}` +
    `&longitude=${originProfile.lng},${destProfile.lng}` +
    `&hourly=temperature_2m` +
    `&timezone=auto` +
    `&start_date=${departureDate}&end_date=${endDate}`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
      next: { revalidate: 1800 },
    });

    // Open-Meteo returns 400 when target date falls outside its live forecast horizon
    if (res.status === 400) {
      return buildSeasonalRouteWeather(originIata, destinationIata, departureDate, originProfile, destProfile);
    }

    if (!res.ok) return null;

    const payload = (await res.json()) as
      | Array<{ hourly?: { temperature_2m?: number[] } }>
      | { hourly?: { temperature_2m?: number[] } };

    const list = Array.isArray(payload) ? payload : [payload, payload];
    const originTemps = list[0]?.hourly?.temperature_2m;
    const destTemps = list[1]?.hourly?.temperature_2m;

    if (!Array.isArray(originTemps) || !Array.isArray(destTemps) || originTemps.length < 24 || destTemps.length < 24) {
      return null;
    }

    return {
      originIata,
      destinationIata,
      departureDate,
      originHourlyC: originTemps.map((t) => Math.round(t)),
      destinationHourlyC: destTemps.map((t) => Math.round(t)),
      source: "forecast",
    };
  } catch {
    return null;
  }
}

/**
 * Pure O(1) per-flight temperature delta lookup using the flight's actual departure and arrival hours.
 */
export function resolveFlightTemperatureDelta(
  weather: RouteWeatherData | null | undefined,
  departureTimeLocal: string,
  arrivalTimeLocal: string,
  durationMinutes: number
): FlightTemperatureDelta | null {
  if (!weather) return null;

  const [depH, depM] = departureTimeLocal.split(":").map(Number);
  const [arrH, arrM] = arrivalTimeLocal.split(":").map(Number);
  if (Number.isNaN(depH) || Number.isNaN(arrH)) return null;

  const depIdx = Math.min(23, Math.max(0, depH + (depM >= 30 ? 1 : 0)));
  const arrHourRounded = Math.min(23, Math.max(0, arrH + (arrM >= 30 ? 1 : 0)));

  // Detect overnight arrival rollover (+1 day) to index the second 24-hour slice cleanly
  const isOvernight = durationMinutes >= 720 || arrH < depH;
  const rawArrIdx = arrHourRounded + (isOvernight ? 24 : 0);
  const arrIdx = Math.min(weather.destinationHourlyC.length - 1, Math.max(0, rawArrIdx));

  const depTempC = weather.originHourlyC[depIdx];
  const arrTempC = weather.destinationHourlyC[arrIdx];
  if (typeof depTempC !== "number" || typeof arrTempC !== "number") return null;

  return {
    depTempC,
    arrTempC,
    deltaC: arrTempC - depTempC,
    depColor: getThermalColor(depTempC),
    arrColor: getThermalColor(arrTempC),
    isTypical: weather.source === "typical",
  };
}
