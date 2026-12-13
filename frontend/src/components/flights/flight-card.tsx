"use client";

import { useId, useState } from "react";
import { CabinTierCard } from "@/components/flights/cabin-tier-card";
import {
  FlightCardFooter,
  FlightCardHeader,
  FlightTrajectoryRow,
} from "@/components/flights/flight-card-sections";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import { resolveFlightTemperatureDelta, RouteWeatherData } from "@/lib/route-weather";
import { Airport, CabinClass, Flight } from "@/types/flights";
import { cn } from "@/lib/utils";

interface FlightCardProps {
  flight: Flight;
  airports?: Airport[];
  routeWeather?: RouteWeatherData | null;
  preferredCabins?: CabinClass[];
  travelerCounts?: { adults: number; children: number; infants: number };
  onSelectHold?: (flight: Flight, selectedCabin: CabinClass) => void;
  holdButtonLabel?: string;
  isHolding?: boolean;
}

const CABIN_LABELS: Record<string, string> = {
  ECONOMY: "Economy",
  PREMIUM_ECONOMY: "Premium Economy",
  BUSINESS: "Business",
  FIRST: "First Class",
  Economy: "Economy",
  "Premium Economy": "Premium Economy",
  Business: "Business",
  First: "First Class",
};

function resolveCity(iata: string, airports?: Airport[]): string | undefined {
  const code = iata.trim().toUpperCase();
  const match =
    airports?.find((a) => a.iataCode.toUpperCase() === code) ??
    OFFICIAL_AIRPORTS.find((a) => a.iataCode.toUpperCase() === code);
  return match?.city;
}

function getCabinGridClass(count: number): string {
  if (count === 1) return "grid-cols-1 sm:grid-cols-2";
  if (count === 2) return "grid-cols-2";
  if (count === 3) return "grid-cols-1 sm:grid-cols-3";
  return "grid-cols-2 lg:grid-cols-4";
}

function getArrivalDateDisplay(flight: Flight): string {
  if (flight.arrivalDateLocal) return flight.arrivalDateLocal;
  if (flight.arrivalTimeLocal < flight.departureTimeLocal) {
    const [y, m, d] = flight.departureDateLocal.split("-").map(Number);
    if (y && m && d) {
      return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    }
  }
  return flight.departureDateLocal;
}

export function FlightCard({
  flight,
  airports,
  routeWeather,
  preferredCabins,
  travelerCounts,
  onSelectHold,
  holdButtonLabel,
  isHolding,
}: FlightCardProps) {
  const [manualCabin, setManualCabin] = useState<CabinClass | null>(null);
  const thermalGradId = `thermal-arc-${useId().replace(/:/g, "")}`;

  const departureCity = resolveCity(flight.departureAirportIata, airports);
  const arrivalCity = resolveCity(flight.arrivalAirportIata, airports);
  const tempShift = resolveFlightTemperatureDelta(
    routeWeather,
    flight.departureTimeLocal,
    flight.arrivalTimeLocal,
    flight.durationMinutes
  );

  const preferredMatch = preferredCabins?.find((c) =>
    flight.cabins.some((fc) => fc.cabinClass === c && fc.availableSeats > 0)
  );
  const selectedCabin = manualCabin ?? preferredMatch ?? flight.cheapestCabin ?? "ECONOMY";
  const activeCabin = flight.cabins.find((c) => c.cabinClass === selectedCabin);

  const thermalRuleStyle = tempShift
    ? {
        backgroundImage: `linear-gradient(90deg, ${tempShift.depColor} 0%, #d5d3d4 50%, ${tempShift.arrColor} 100%)`,
      }
    : undefined;

  return (
    <article className="w-full bg-white rounded-none rounded-br-[25px] border border-[var(--rule)] p-5 sm:p-7 transition-colors duration-300 hover:border-[var(--ink)] tabular-nums">
      <FlightCardHeader flight={flight} />

      <div
        aria-hidden="true"
        style={thermalRuleStyle}
        className={cn("w-full", tempShift ? "h-[2px] opacity-80" : "h-px bg-[var(--rule)]")}
      />

      <FlightTrajectoryRow
        flight={flight}
        departureCity={departureCity}
        arrivalCity={arrivalCity}
        arrivalDateDisplay={getArrivalDateDisplay(flight)}
        tempShift={tempShift}
        thermalGradId={thermalGradId}
      />

      <div className="pt-4 sm:pt-5 border-t border-[var(--rule)]">
        <div className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em] mb-3">
          Select cabin &amp; baggage allowance
        </div>

        <div className={cn("grid gap-2.5 sm:gap-3", getCabinGridClass(flight.cabins.length))}>
          {flight.cabins.map((cabin) => (
            <CabinTierCard
              key={cabin.cabinClass}
              cabin={cabin}
              label={CABIN_LABELS[cabin.cabinClass] || String(cabin.cabinClass).replace(/_/g, " ")}
              isSelected={selectedCabin === cabin.cabinClass}
              onSelect={() => setManualCabin(cabin.cabinClass)}
            />
          ))}
        </div>
      </div>

      <FlightCardFooter
        flight={flight}
        selectedCabin={selectedCabin}
        unitPrice={activeCabin?.price || 0}
        travelerCounts={travelerCounts}
        onSelectHold={onSelectHold}
        holdButtonLabel={holdButtonLabel}
        isHolding={isHolding}
      />
    </article>
  );
}
