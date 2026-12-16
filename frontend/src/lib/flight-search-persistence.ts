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

export function addIsoDays(isoDate: string, offsetDays: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getDefaultFlightDates(1, 7).returnDate;
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + offsetDays);
  return formatLocalIsoDate(dt);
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
  const rawOrigin = params.origin?.trim().toUpperCase() || "";
  const rawDestination = params.destination?.trim().toUpperCase() || "";
  const origin = IATA_RE.test(rawOrigin) ? rawOrigin : "";
  const destination = IATA_RE.test(rawDestination) ? rawDestination : "";
  const defaults = getDefaultFlightDates(1, 7);
  const departureDate =
    params.departureDate &&
    ISO_DATE_RE.test(params.departureDate) &&
    params.departureDate >= defaults.todayIso
      ? params.departureDate
      : defaults.departureDate;
  const hasTypedTravelers =
    params.adults !== undefined ||
    params.children !== undefined ||
    params.infants !== undefined;
  const adults = Math.min(
    9,
    Math.max(1, Math.floor(Number(params.adults ?? params.passengers ?? 1) || 1))
  );
  const children = hasTypedTravelers
    ? Math.min(9 - adults, Math.max(0, Math.floor(Number(params.children || 0) || 0)))
    : 0;
  const infants = hasTypedTravelers
    ? Math.min(adults, Math.max(0, Math.floor(Number(params.infants || 0) || 0)))
    : 0;
  const passengers = hasTypedTravelers
    ? Math.min(9, adults + children)
    : Math.min(9, Math.max(1, Math.floor(Number(params.passengers || 1) || 1)));
  const tripType: "one-way" | "round-trip" =
    params.tripType === "round-trip" || params.tripType === "one-way"
      ? params.tripType
      : params.returnDate && ISO_DATE_RE.test(params.returnDate)
      ? "round-trip"
      : "one-way";

  const query = new URLSearchParams();
  if (origin) query.set("origin", origin);
  if (destination) query.set("destination", destination);
  query.set("departureDate", departureDate);
  query.set("passengers", String(passengers));
  query.set("adults", String(adults));
  query.set("children", String(children));
  query.set("infants", String(infants));
  query.set("tripType", tripType);

  if (tripType === "round-trip") {
    const validReturn =
      params.returnDate &&
      ISO_DATE_RE.test(params.returnDate) &&
      params.returnDate >= departureDate
        ? params.returnDate
        : addIsoDays(departureDate, 7);
    query.set("returnDate", validReturn);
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

  const rawAdults = Number(sp.get("adults"));
  const rawChildren = Number(sp.get("children"));
  const rawInfants = Number(sp.get("infants"));
  const rawPassengers = Number(sp.get("passengers"));

  if (
    sp.has("adults") ||
    sp.has("children") ||
    sp.has("infants")
  ) {
    const adults = Number.isFinite(rawAdults) && rawAdults >= 1 ? Math.min(9, Math.floor(rawAdults)) : 1;
    const children = Number.isFinite(rawChildren) && rawChildren >= 0 ? Math.min(9 - adults, Math.floor(rawChildren)) : 0;
    const infants = Number.isFinite(rawInfants) && rawInfants >= 0 ? Math.min(adults, Math.floor(rawInfants)) : 0;
    parsed.adults = adults;
    parsed.children = children;
    parsed.infants = infants;
    parsed.passengers = Math.min(9, adults + children);
  } else if (Number.isFinite(rawPassengers) && rawPassengers >= 1) {
    const seated = Math.min(9, Math.floor(rawPassengers));
    parsed.passengers = seated;
    parsed.adults = seated;
    parsed.children = 0;
    parsed.infants = 0;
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
  const origin = params.origin?.trim().toUpperCase() || "";
  const destination = params.destination?.trim().toUpperCase() || "";
  if (!IATA_RE.test(origin) || !IATA_RE.test(destination) || origin === destination) {
    return;
  }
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
  if (!parsed.origin || !parsed.destination || parsed.origin === parsed.destination) {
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

export function formatTravelerSummary(
  counts: { adults?: number; children?: number; infants?: number },
  compact = false
): string {
  const adults = Math.max(1, counts.adults ?? 1);
  const childrenCount = Math.max(0, counts.children ?? 0);
  const infants = Math.max(0, counts.infants ?? 0);

  if (compact) {
    if (childrenCount === 0 && infants === 0) return String(adults);
    const compactParts = [`${adults}A`];
    if (childrenCount > 0) compactParts.push(`${childrenCount}C`);
    if (infants > 0) compactParts.push(`${infants}I`);
    return compactParts.join(" · ");
  }

  const parts = [`${adults} ${adults === 1 ? "Adult" : "Adults"}`];
  if (childrenCount > 0) {
    parts.push(`${childrenCount} ${childrenCount === 1 ? "Child" : "Children"}`);
  }
  if (infants > 0) {
    parts.push(`${infants} ${infants === 1 ? "Infant" : "Infants"}`);
  }
  return parts.join(", ");
}

export function calculateGroupFare(
  unitPrice: number,
  counts: { adults?: number; children?: number; infants?: number }
): {
  seatedCount: number;
  totalTravelers: number;
  seatedTotal: number;
  infantUnitPrice: number;
  infantTotal: number;
  totalFare: number;
} {
  const adults = Math.max(1, counts.adults ?? 1);
  const childrenCount = Math.max(0, counts.children ?? 0);
  const infants = Math.max(0, counts.infants ?? 0);
  const seatedCount = adults + childrenCount;
  const seatedTotal = Math.round(unitPrice * seatedCount * 100) / 100;
  const infantUnitPrice = Math.round(unitPrice * 0.1 * 100) / 100;
  const infantTotal = Math.round(infantUnitPrice * infants * 100) / 100;

  return {
    seatedCount,
    totalTravelers: seatedCount + infants,
    seatedTotal,
    infantUnitPrice,
    infantTotal,
    totalFare: Math.round((seatedTotal + infantTotal) * 100) / 100,
  };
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
