import {
  BackendCabinClass,
  BaggagePolicy,
  CabinClass,
  CabinInventory,
  CancellationPolicy,
  Flight,
  FlightDetail,
} from "@/types/flights";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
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
    departureAirportIata: raw.departureAirportIata || "CAI",
    arrivalAirportIata: raw.arrivalAirportIata || "DXB",
    departureDateLocal: raw.departureDateLocal || getDefaultFlightDates().departureDate,
    arrivalDateLocal,
    departureTimeLocal: formatTime(raw.departureTimeLocal),
    arrivalTimeLocal: formatTime(raw.arrivalTimeLocal),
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
  };
  cancellationPolicy?: {
    freeCancellationHours?: number;
    refundPercentage?: number;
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

  const cheapestCabin = cabins[0]?.cabinClass || "ECONOMY";
  const cheapestPrice = cabins.reduce((min, c) => (c.price > 0 && c.price < min ? c.price : min), cabins[0]?.price || 0);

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
  };

  const cancellationPolicy: CancellationPolicy = {
    freeCancellationHours: rawAirline?.cancellationPolicy?.freeCancellationHours ?? 24,
    refundPercentage: rawAirline?.cancellationPolicy?.refundPercentage ?? 80,
  };

  const departureIata = raw.departureAirportIata || "CAI";
  const arrivalIata = raw.arrivalAirportIata || "DXB";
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

export function getFallbackFlights(
  origin: string,
  destination: string,
  departureDate: string,
  isReturn: boolean = false
): Flight[] {
  const orig = isReturn ? destination : origin;
  const dest = isReturn ? origin : destination;
  const date = departureDate || getDefaultFlightDates().departureDate;

  return [
    {
      _id: `fallback-${isReturn ? "ret" : "out"}-1`,
      flightNumber: isReturn ? "MS 986" : "MS 985",
      airlineId: "airline-egyptair",
      airlineName: "EgyptAir",
      airlineIata: "MS",
      departureAirportIata: orig,
      arrivalAirportIata: dest,
      departureDateLocal: date,
      departureTimeLocal: isReturn ? "14:30" : "08:30",
      arrivalTimeLocal: isReturn ? "17:10" : "13:10",
      durationMinutes: 160,
      status: "Scheduled",
      cheapestPrice: 280,
      cheapestCabin: "ECONOMY",
      cabins: [
        {
          cabinClass: "ECONOMY",
          seatCount: 180,
          bookedSeats: 45,
          heldSeats: 2,
          availableSeats: 133,
          price: 280,
          baggageAllowanceKg: 23,
        },
        {
          cabinClass: "PREMIUM_ECONOMY",
          seatCount: 30,
          bookedSeats: 12,
          heldSeats: 1,
          availableSeats: 17,
          price: 450,
          baggageAllowanceKg: 23,
        },
        {
          cabinClass: "BUSINESS",
          seatCount: 24,
          bookedSeats: 18,
          heldSeats: 3,
          availableSeats: 3,
          price: 820,
          baggageAllowanceKg: 32,
        },
        {
          cabinClass: "FIRST",
          seatCount: 8,
          bookedSeats: 6,
          heldSeats: 0,
          availableSeats: 2,
          price: 1650,
          baggageAllowanceKg: 32,
        },
      ],
    },
    {
      _id: `fallback-${isReturn ? "ret" : "out"}-2`,
      flightNumber: isReturn ? "EK 927" : "EK 928",
      airlineId: "airline-emirates",
      airlineName: "Emirates",
      airlineIata: "EK",
      departureAirportIata: orig,
      arrivalAirportIata: dest,
      departureDateLocal: date,
      departureTimeLocal: isReturn ? "08:15" : "12:05",
      arrivalTimeLocal: isReturn ? "10:55" : "16:40",
      durationMinutes: 155,
      status: "Scheduled",
      cheapestPrice: 310,
      cheapestCabin: "ECONOMY",
      cabins: [
        {
          cabinClass: "ECONOMY",
          seatCount: 240,
          bookedSeats: 90,
          heldSeats: 4,
          availableSeats: 146,
          price: 310,
          baggageAllowanceKg: 25,
        },
        {
          cabinClass: "PREMIUM_ECONOMY",
          seatCount: 40,
          bookedSeats: 22,
          heldSeats: 2,
          availableSeats: 16,
          price: 520,
          baggageAllowanceKg: 30,
        },
        {
          cabinClass: "BUSINESS",
          seatCount: 36,
          bookedSeats: 28,
          heldSeats: 2,
          availableSeats: 6,
          price: 1150,
          baggageAllowanceKg: 40,
        },
        {
          cabinClass: "FIRST",
          seatCount: 12,
          bookedSeats: 8,
          heldSeats: 1,
          availableSeats: 3,
          price: 2400,
          baggageAllowanceKg: 50,
        },
      ],
    },
    {
      _id: `fallback-${isReturn ? "ret" : "out"}-3`,
      flightNumber: isReturn ? "SV 303" : "SV 302",
      airlineId: "airline-saudia",
      airlineName: "Saudia",
      airlineIata: "SV",
      departureAirportIata: orig,
      arrivalAirportIata: dest,
      departureDateLocal: date,
      departureTimeLocal: isReturn ? "19:00" : "16:15",
      arrivalTimeLocal: isReturn ? "21:40" : "21:00",
      durationMinutes: 165,
      status: "Scheduled",
      cheapestPrice: 260,
      cheapestCabin: "ECONOMY",
      cabins: [
        {
          cabinClass: "ECONOMY",
          seatCount: 200,
          bookedSeats: 80,
          heldSeats: 0,
          availableSeats: 120,
          price: 260,
          baggageAllowanceKg: 23,
        },
        {
          cabinClass: "PREMIUM_ECONOMY",
          seatCount: 32,
          bookedSeats: 14,
          heldSeats: 1,
          availableSeats: 17,
          price: 420,
          baggageAllowanceKg: 25,
        },
        {
          cabinClass: "BUSINESS",
          seatCount: 28,
          bookedSeats: 20,
          heldSeats: 2,
          availableSeats: 6,
          price: 790,
          baggageAllowanceKg: 32,
        },
        {
          cabinClass: "FIRST",
          seatCount: 8,
          bookedSeats: 6,
          heldSeats: 0,
          availableSeats: 2,
          price: 1500,
          baggageAllowanceKg: 32,
        },
      ],
    },
    {
      _id: `fallback-${isReturn ? "ret" : "out"}-4`,
      flightNumber: isReturn ? "FZ 141" : "FZ 142",
      airlineId: "airline-flydubai",
      airlineName: "Flydubai",
      airlineIata: "FZ",
      departureAirportIata: orig,
      arrivalAirportIata: dest,
      departureDateLocal: date,
      departureTimeLocal: isReturn ? "23:10" : "21:40",
      arrivalTimeLocal: isReturn ? "01:50" : "02:15",
      durationMinutes: 155,
      status: "Scheduled",
      cheapestPrice: 210,
      cheapestCabin: "ECONOMY",
      cabins: [
        {
          cabinClass: "ECONOMY",
          seatCount: 160,
          bookedSeats: 70,
          heldSeats: 2,
          availableSeats: 88,
          price: 210,
          baggageAllowanceKg: 20,
        },
        {
          cabinClass: "PREMIUM_ECONOMY",
          seatCount: 20,
          bookedSeats: 10,
          heldSeats: 0,
          availableSeats: 10,
          price: 340,
          baggageAllowanceKg: 25,
        },
        {
          cabinClass: "BUSINESS",
          seatCount: 16,
          bookedSeats: 10,
          heldSeats: 1,
          availableSeats: 5,
          price: 650,
          baggageAllowanceKg: 30,
        },
      ],
    },
  ];
}

export function getFallbackFlightDetail(id: string): FlightDetail | null {
  const isReturn = id.includes("-ret-");
  const orig = isReturn ? "DXB" : "CAI";
  const dest = isReturn ? "CAI" : "DXB";
  const fallbackList = getFallbackFlights(orig, dest, getDefaultFlightDates().departureDate, isReturn);
  const matched = fallbackList.find((f) => f._id === id) || fallbackList[0];
  if (!matched) return null;

  const depAirport = OFFICIAL_AIRPORTS.find((a) => a.iataCode === matched.departureAirportIata);
  const arrAirport = OFFICIAL_AIRPORTS.find((a) => a.iataCode === matched.arrivalAirportIata);

  return {
    _id: id,
    flightNumber: matched.flightNumber,
    airlineId: matched.airlineId,
    airlineName: matched.airlineName,
    airlineIata: matched.airlineIata,
    airlineLogoUrl: matched.airlineLogoUrl,
    departureAirportIata: matched.departureAirportIata,
    arrivalAirportIata: matched.arrivalAirportIata,
    departureDateLocal: matched.departureDateLocal,
    departureTimeLocal: matched.departureTimeLocal,
    arrivalTimeLocal: matched.arrivalTimeLocal,
    departureTimeUtc: `${matched.departureDateLocal}T${matched.departureTimeLocal}:00.000Z`,
    arrivalTimeUtc: `${matched.departureDateLocal}T${matched.arrivalTimeLocal}:00.000Z`,
    durationMinutes: matched.durationMinutes,
    status: "Scheduled",
    cabins: matched.cabins || [],
    cheapestPrice: matched.cheapestPrice,
    cheapestCabin: matched.cheapestCabin,
    departureAirport: {
      name: depAirport?.name || matched.departureAirportIata,
      city: depAirport?.city || matched.departureAirportIata,
      country: depAirport?.country || "",
      timezone: depAirport?.timezone || "UTC",
    },
    arrivalAirport: {
      name: arrAirport?.name || matched.arrivalAirportIata,
      city: arrAirport?.city || matched.arrivalAirportIata,
      country: arrAirport?.country || "",
      timezone: arrAirport?.timezone || "UTC",
    },
    baggagePolicy: {
      cabinBagAllowanceKg: 8,
      checkedBagAllowanceKg: 23,
      excessBagFeePerKg: 20,
    },
    cancellationPolicy: {
      freeCancellationHours: 24,
      refundPercentage: 80,
    },
  };
}
