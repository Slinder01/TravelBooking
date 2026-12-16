import {
  BackendCabinClass,
  BaggagePolicy,
  CabinClass,
  CabinInventory,
  CancellationPolicy,
  Flight,
  FlightDetail,
} from "@/types/flights";
import { getDefaultFlightDates } from "@/lib/flight-search-persistence";

export const CABIN_LABELS: Record<CabinClass, string> = {
  ECONOMY: "Economy",
  PREMIUM_ECONOMY: "Premium Economy",
  BUSINESS: "Business Class",
  FIRST: "First Class",
};

export function toBackendCabinClass(cabin: CabinClass): BackendCabinClass {
  switch (cabin) {
    case "ECONOMY":
      return "Economy";
    case "PREMIUM_ECONOMY":
      return "Premium Economy";
    case "BUSINESS":
      return "Business";
    case "FIRST":
      return "First";
  }
}

export function fromBackendCabinClass(raw?: string): CabinClass {
  const norm = (raw || "").toUpperCase().replace(/\s+/g, "_");
  if (norm.includes("PREMIUM")) return "PREMIUM_ECONOMY";
  if (norm.includes("BUSINESS")) return "BUSINESS";
  if (norm.includes("FIRST")) return "FIRST";
  return "ECONOMY";
}

export function parseCabinClassParam(raw?: string): CabinClass | undefined {
  if (!raw) return undefined;
  const norm = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (norm === "ECONOMY") return "ECONOMY";
  if (norm === "PREMIUM_ECONOMY" || norm === "PREMIUM") return "PREMIUM_ECONOMY";
  if (norm === "BUSINESS" || norm === "BUSINESS_CLASS") return "BUSINESS";
  if (norm === "FIRST" || norm === "FIRST_CLASS") return "FIRST";
  return undefined;
}

export interface RawBackendCabin {
  cabinClass?: string;
  seatCount?: number;
  bookedSeats?: number;
  heldSeats?: number;
  availableSeats?: number;
  pricePerPassenger?: number;
  price?: number;
  baggageMaxWeightKg?: number;
  baggageAllowanceKg?: number;
}

export interface RawBackendFlight {
  id?: string;
  _id?: string;
  flightNumber?: string;
  airline?: {
    _id?: string;
    name?: string;
    iataCode?: string;
    logoUrl?: string;
  };
  airlineId?: string;
  airlineName?: string;
  departureAirportIata?: string;
  arrivalAirportIata?: string;
  departureDateLocal?: string;
  departureTimeLocal?: string;
  arrivalTimeLocal?: string;
  departureTimeUtc?: string;
  arrivalTimeUtc?: string;
  durationMinutes?: number;
  status?: string;
  availableCabins?: RawBackendCabin[];
  cabins?: RawBackendCabin[];
  selectedCabin?: {
    cabinClass?: string;
    pricePerPassenger?: number;
  };
}

/**
 * Transforms raw backend MongoDB flight document payload into strongly-typed frontend Flight model.
 */
export function mapBackendFlight(raw: RawBackendFlight): Flight {
  const formatTime = (t?: string) => {
    if (!t) return "10:00";
    if (t.includes("T")) return t.split("T")[1].slice(0, 5);
    return t.slice(0, 5);
  };

  const rawCabins: RawBackendCabin[] = raw.availableCabins || raw.cabins || [];
  const cabins: CabinInventory[] = rawCabins.map((c: RawBackendCabin) => ({
    cabinClass: fromBackendCabinClass(c.cabinClass),
    seatCount: c.seatCount || 0,
    bookedSeats: c.bookedSeats || 0,
    heldSeats: c.heldSeats || 0,
    availableSeats:
      c.availableSeats !== undefined
        ? c.availableSeats
        : (c.seatCount || 0) - (c.bookedSeats || 0) - (c.heldSeats || 0),
    price: c.pricePerPassenger || c.price || 0,
    baggageAllowanceKg: c.baggageMaxWeightKg || c.baggageAllowanceKg || 23,
  }));

  const cheapestCabin = raw.selectedCabin
    ? fromBackendCabinClass(raw.selectedCabin.cabinClass)
    : cabins[0]?.cabinClass || "ECONOMY";

  const cheapestPrice =
    raw.selectedCabin?.pricePerPassenger || cabins[0]?.price || 0;

  const mapStatus = (s?: string): Flight["status"] => {
    if (s === "Delayed" || s === "Departed" || s === "Arrived" || s === "Cancelled") {
      return s;
    }
    return "Scheduled";
  };

  const arrivalDateLocal =
    raw.arrivalTimeLocal && raw.arrivalTimeLocal.includes("T")
      ? raw.arrivalTimeLocal.split("T")[0]
      : undefined;

  return {
    _id: raw.id || raw._id || `flight-${raw.flightNumber || "FL-100"}-${raw.departureDateLocal || getDefaultFlightDates().departureDate}`,
    flightNumber: raw.flightNumber || "FL 100",
    airlineId: raw.airline?._id || raw.airlineId || "",
    airlineName: raw.airline?.name || raw.airlineName || "Scheduled Airline",
    airlineIata: raw.airline?.iataCode || (raw.flightNumber ? raw.flightNumber.replace(/[^A-Za-z]/g, "").slice(0, 2) : "MS"),
    airlineLogoUrl: raw.airline?.logoUrl || undefined,
    departureAirportIata: raw.departureAirportIata?.trim().toUpperCase() || "",
    arrivalAirportIata: raw.arrivalAirportIata?.trim().toUpperCase() || "",
    departureDateLocal: raw.departureDateLocal || getDefaultFlightDates().departureDate,
    arrivalDateLocal,
    departureTimeLocal: formatTime(raw.departureTimeLocal),
    arrivalTimeLocal: formatTime(raw.arrivalTimeLocal),
    departureTimeUtc: raw.departureTimeUtc,
    arrivalTimeUtc: raw.arrivalTimeUtc,
    durationMinutes: raw.durationMinutes || 180,
    status: mapStatus(raw.status),
    cabins,
    cheapestPrice,
    cheapestCabin,
  };
}

export interface RawFlightDetailAirport {
  _id?: string;
  name?: string;
  city?: string;
  country?: string;
  timeZone?: string;
  timezone?: string;
}

export interface RawFlightDetailAirline {
  _id?: string;
  name?: string;
  iataCode?: string;
  logoUrl?: string;
  baggagePolicy?: {
    cabinBagAllowanceKg?: number;
    checkedBagAllowanceKg?: number;
    excessBagFeePerKg?: number;
    extraBagPrice?: number | null;
    maxExtraBagsPerPassenger?: number;
  };
  cancellationPolicy?: {
    freeCancellationHours?: number;
    refundPercentage?: number;
    tiers?: Array<{ hoursBefore: number; refundPercentage: number }>;
  };
}

export interface RawFlightDetailCabin {
  cabinClass?: string;
  seatCount?: number;
  bookedSeats?: number;
  heldSeats?: number;
  price?: number;
  freeBaggageBags?: number;
  baggageMaxWeightKg?: number;
  baggageAllowanceKg?: number;
}

export interface RawFlightDetail {
  _id?: string;
  id?: string;
  flightNumber?: string;
  airlineId?: RawFlightDetailAirline | string;
  departureAirportId?: RawFlightDetailAirport | string;
  departureAirportIata?: string;
  arrivalAirportId?: RawFlightDetailAirport | string;
  arrivalAirportIata?: string;
  departureTimeUtc?: string;
  arrivalTimeUtc?: string;
  departureTimeLocal?: string;
  arrivalTimeLocal?: string;
  departureDateLocal?: string;
  status?: string;
  cabins?: RawFlightDetailCabin[];
}

export function mapBackendFlightDetail(raw: RawFlightDetail): FlightDetail {
  const formatTime = (t?: string) => {
    if (!t) return "10:00";
    if (t.includes("T")) return t.split("T")[1].slice(0, 5);
    return t.slice(0, 5);
  };

  const rawAirline = typeof raw.airlineId === "object" && raw.airlineId !== null ? raw.airlineId : undefined;
  const rawDepAirport = typeof raw.departureAirportId === "object" && raw.departureAirportId !== null ? raw.departureAirportId : undefined;
  const rawArrAirport = typeof raw.arrivalAirportId === "object" && raw.arrivalAirportId !== null ? raw.arrivalAirportId : undefined;

  const rawCabins: RawFlightDetailCabin[] = raw.cabins || [];
  const cabins: CabinInventory[] = rawCabins.map((c) => ({
    cabinClass: fromBackendCabinClass(c.cabinClass),
    seatCount: c.seatCount || 0,
    bookedSeats: c.bookedSeats || 0,
    heldSeats: c.heldSeats || 0,
    availableSeats: Math.max(0, (c.seatCount || 0) - (c.bookedSeats || 0) - (c.heldSeats || 0)),
    price: c.price || 0,
    baggageAllowanceKg: c.baggageMaxWeightKg ?? c.baggageAllowanceKg ?? 23,
    freeBaggageBags: c.freeBaggageBags !== undefined ? c.freeBaggageBags : 1,
  }));

  const availablePricedCabins = cabins.filter((c) => c.availableSeats > 0 && c.price > 0);
  const pricedCabins = availablePricedCabins.length > 0
    ? availablePricedCabins
    : cabins.filter((c) => c.price > 0);
  const cheapestEntry = pricedCabins.reduce<CabinInventory | undefined>(
    (best, c) => (!best || c.price < best.price ? c : best),
    undefined
  );
  const cheapestCabin = cheapestEntry?.cabinClass || cabins[0]?.cabinClass || "ECONOMY";
  const cheapestPrice = cheapestEntry?.price || cabins[0]?.price || 0;

  const mapStatus = (s?: string): Flight["status"] => {
    if (s === "Delayed" || s === "Departed" || s === "Arrived" || s === "Cancelled") {
      return s;
    }
    return "Scheduled";
  };

  let durationMinutes = 180;
  if (raw.departureTimeUtc && raw.arrivalTimeUtc) {
    const diff = new Date(raw.arrivalTimeUtc).getTime() - new Date(raw.departureTimeUtc).getTime();
    if (!Number.isNaN(diff) && diff > 0) {
      durationMinutes = Math.round(diff / 60000);
    }
  }

  const baggagePolicy: BaggagePolicy = {
    cabinBagAllowanceKg: rawAirline?.baggagePolicy?.cabinBagAllowanceKg ?? 7,
    checkedBagAllowanceKg: rawAirline?.baggagePolicy?.checkedBagAllowanceKg ?? 23,
    excessBagFeePerKg: rawAirline?.baggagePolicy?.excessBagFeePerKg ?? 20,
    extraBagPrice: rawAirline?.baggagePolicy?.extraBagPrice ?? null,
    maxExtraBagsPerPassenger: rawAirline?.baggagePolicy?.maxExtraBagsPerPassenger ?? 2,
  };

  const cancellationPolicy: CancellationPolicy = {
    freeCancellationHours: rawAirline?.cancellationPolicy?.freeCancellationHours ?? 24,
    refundPercentage: rawAirline?.cancellationPolicy?.refundPercentage ?? 80,
    tiers: rawAirline?.cancellationPolicy?.tiers ?? [],
  };

  const departureIata = raw.departureAirportIata?.trim().toUpperCase() || "";
  const arrivalIata = raw.arrivalAirportIata?.trim().toUpperCase() || "";
  const departureDateLocal = raw.departureDateLocal || getDefaultFlightDates().departureDate;
  const arrivalDateLocal =
    raw.arrivalTimeLocal && raw.arrivalTimeLocal.includes("T")
      ? raw.arrivalTimeLocal.split("T")[0]
      : undefined;
  const departureTimeLocal = formatTime(raw.departureTimeLocal);
  const arrivalTimeLocal = formatTime(raw.arrivalTimeLocal);

  return {
    _id: raw._id || raw.id || `flight-${raw.flightNumber || "FL-100"}-${departureDateLocal}`,
    flightNumber: raw.flightNumber || "FL 100",
    airlineId: rawAirline?._id || (typeof raw.airlineId === "string" ? raw.airlineId : ""),
    airlineName: rawAirline?.name || "Commercial Airline",
    airlineIata: rawAirline?.iataCode || (raw.flightNumber ? raw.flightNumber.replace(/[^A-Za-z]/g, "").slice(0, 2) : "MS"),
    airlineLogoUrl: rawAirline?.logoUrl || undefined,
    departureAirportIata: departureIata,
    arrivalAirportIata: arrivalIata,
    departureDateLocal,
    arrivalDateLocal,
    departureTimeLocal,
    arrivalTimeLocal,
    departureTimeUtc: raw.departureTimeUtc || `${departureDateLocal}T${departureTimeLocal}:00.000Z`,
    arrivalTimeUtc: raw.arrivalTimeUtc || `${departureDateLocal}T${arrivalTimeLocal}:00.000Z`,
    durationMinutes,
    status: mapStatus(raw.status),
    cabins,
    cheapestPrice,
    cheapestCabin,
    departureAirport: {
      name: rawDepAirport?.name || departureIata,
      city: rawDepAirport?.city || departureIata,
      country: rawDepAirport?.country || "",
      timezone: rawDepAirport?.timeZone || rawDepAirport?.timezone || "UTC",
    },
    arrivalAirport: {
      name: rawArrAirport?.name || arrivalIata,
      city: rawArrAirport?.city || arrivalIata,
      country: rawArrAirport?.country || "",
      timezone: rawArrAirport?.timeZone || rawArrAirport?.timezone || "UTC",
    },
    baggagePolicy,
    cancellationPolicy,
  };
}
