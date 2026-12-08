import { CabinClass, FlightSearchParams } from "@/types/flights";

export const LAST_FLIGHT_SEARCH_COOKIE = "voya_last_flight_search";
const SEARCH_CHANGE_EVENT = "voya:flight-search-change";

const VALID_CABINS = new Set<CabinClass>([
  "ECONOMY",
  "PREMIUM_ECONOMY",
  "BUSINESS",
  "FIRST",
]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IATA_RE = /^[A-Z]{3}$/;

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDefaultFlightDates(
  offsetDays = 1,
  tripLengthDays = 7
): {
  todayIso: string;
  departureDate: string;
  returnDate: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dep = new Date(today);
  dep.setDate(today.getDate() + offsetDays);
  const ret = new Date(dep);
  ret.setDate(dep.getDate() + tripLengthDays);
  return {
    todayIso: formatLocalIsoDate(today),
    departureDate: formatLocalIsoDate(dep),
    returnDate: formatLocalIsoDate(ret),
  };
}

export function buildFlightSearchQueryString(
  params: Partial<FlightSearchParams>
): string {
  const origin = (params.origin || "CAI").trim().toUpperCase();
  const destination = (params.destination || "DXB").trim().toUpperCase();
  const defaults = getDefaultFlightDates(1, 7);
  const departureDate =
    params.departureDate &&
    ISO_DATE_RE.test(params.departureDate) &&
    params.departureDate >= defaults.todayIso
      ? params.departureDate
      : defaults.departureDate;
  const passengers = Math.max(1, Number(params.passengers || 1));
  const tripType: "one-way" | "round-trip" =
    params.tripType === "round-trip" || params.tripType === "one-way"
      ? params.tripType
      : params.returnDate && ISO_DATE_RE.test(params.returnDate)
      ? "round-trip"
      : "one-way";

  const query = new URLSearchParams({
    origin,
    destination,
    departureDate,
    passengers: String(passengers),
    tripType,
  });

  if (
    tripType === "round-trip" &&
    params.returnDate &&
    ISO_DATE_RE.test(params.returnDate)
  ) {
    query.set("returnDate", params.returnDate);
  }

  if (params.cabinClass && VALID_CABINS.has(params.cabinClass)) {
    query.set("cabinClass", params.cabinClass);
  }

  return query.toString();
}

export function parseFlightSearchQueryString(
  raw?: string | null
): Partial<FlightSearchParams> {
  if (!raw) return {};

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }

  const sp = new URLSearchParams(decoded.startsWith("?") ? decoded.slice(1) : decoded);
  const parsed: Partial<FlightSearchParams> = {};

  const origin = sp.get("origin")?.trim().toUpperCase();
  if (origin && IATA_RE.test(origin)) parsed.origin = origin;

  const destination = sp.get("destination")?.trim().toUpperCase();
  if (destination && IATA_RE.test(destination)) parsed.destination = destination;

  const departureDate = sp.get("departureDate")?.trim();
  if (departureDate && ISO_DATE_RE.test(departureDate)) {
    parsed.departureDate = departureDate;
  }

  const returnDate = sp.get("returnDate")?.trim();
  if (returnDate && ISO_DATE_RE.test(returnDate)) {
    parsed.returnDate = returnDate;
  }

  const tripType = sp.get("tripType");
  if (tripType === "round-trip" || tripType === "one-way") {
    parsed.tripType = tripType;
  } else if (parsed.returnDate) {
    parsed.tripType = "round-trip";
  }

  if (parsed.tripType === "one-way") {
    delete parsed.returnDate;
  }

  const passengers = Number(sp.get("passengers"));
  if (Number.isFinite(passengers) && passengers >= 1) {
    parsed.passengers = Math.min(9, Math.floor(passengers));
  }

  const cabin = sp.get("cabinClass") as CabinClass | null;
  if (cabin && VALID_CABINS.has(cabin)) {
    parsed.cabinClass = cabin;
  }

  return parsed;
}

function readCookieClient(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length);
    }
  }
  return null;
}

export function saveLastFlightSearch(params: Partial<FlightSearchParams>): void {
  if (typeof window === "undefined") return;
  const qs = buildFlightSearchQueryString(params);
  try {
    window.sessionStorage.setItem(LAST_FLIGHT_SEARCH_COOKIE, qs);
  } catch {
    // Ignore storage quota / private mode failures
  }
  document.cookie = `${LAST_FLIGHT_SEARCH_COOKIE}=${encodeURIComponent(qs)}; path=/; max-age=86400; SameSite=Lax`;
  window.dispatchEvent(new Event(SEARCH_CHANGE_EVENT));
}

export function getLastFlightSearchHref(): string {
  if (typeof window === "undefined") return "/flights";
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(LAST_FLIGHT_SEARCH_COOKIE);
  } catch {
    raw = null;
  }
  if (!raw) {
    raw = readCookieClient(LAST_FLIGHT_SEARCH_COOKIE);
  }
  const parsed = parseFlightSearchQueryString(raw);
  if (!parsed.origin && !parsed.destination && !parsed.departureDate && !parsed.tripType) {
    return "/flights";
  }
  const defaults = getDefaultFlightDates(1, 7);
  if (parsed.departureDate && parsed.departureDate < defaults.todayIso) {
    parsed.departureDate = defaults.departureDate;
    if (parsed.returnDate && parsed.returnDate <= defaults.departureDate) {
      parsed.returnDate = defaults.returnDate;
    }
  }
  return `/flights?${buildFlightSearchQueryString(parsed)}`;
}

export function subscribeLastFlightSearch(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SEARCH_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SEARCH_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
