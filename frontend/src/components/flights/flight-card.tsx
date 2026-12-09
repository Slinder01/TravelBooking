"use client";

import { useId, useState, ViewTransition } from "react";
import Link from "next/link";
import { AirplaneIcon, ArrowUpRightIcon } from "@/components/ui/icons";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { CabinTierCard } from "@/components/flights/cabin-tier-card";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import { resolveFlightTemperatureDelta, RouteWeatherData } from "@/lib/route-weather";
import { Airport, CabinClass, Flight } from "@/types/flights";
import { cn, formatCurrency, formatMinutes } from "@/lib/utils";

interface FlightCardProps {
  flight: Flight;
  airports?: Airport[];
  routeWeather?: RouteWeatherData | null;
  preferredCabins?: CabinClass[];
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

export function FlightCard({
  flight,
  airports,
  routeWeather,
  preferredCabins,
  onSelectHold,
  holdButtonLabel,
  isHolding,
}: FlightCardProps) {
  const [manualCabin, setManualCabin] = useState<CabinClass | null>(null);
  const thermalGradId = `thermal-arc-${useId().replace(/:/g, "")}`;

  const resolveCity = (iata: string): string | undefined => {
    const code = iata.trim().toUpperCase();
    const match =
      airports?.find((a) => a.iataCode.toUpperCase() === code) ??
      OFFICIAL_AIRPORTS.find((a) => a.iataCode.toUpperCase() === code);
    return match?.city;
  };

  const departureCity = resolveCity(flight.departureAirportIata);
  const arrivalCity = resolveCity(flight.arrivalAirportIata);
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
  const cabinGridClass =
    flight.cabins.length === 1
      ? "grid-cols-1 sm:grid-cols-2"
      : flight.cabins.length === 2
      ? "grid-cols-2"
      : flight.cabins.length === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : "grid-cols-2 lg:grid-cols-4";

  const arrivalDateDisplay = (() => {
    if (flight.arrivalDateLocal) return flight.arrivalDateLocal;
    if (flight.arrivalTimeLocal < flight.departureTimeLocal) {
      const [y, m, d] = flight.departureDateLocal.split("-").map(Number);
      if (y && m && d) {
        const next = new Date(Date.UTC(y, m - 1, d + 1));
        return next.toISOString().slice(0, 10);
      }
    }
    return flight.departureDateLocal;
  })();

  const isScheduled = flight.status === "Scheduled";
  const thermalWashStyle = tempShift
    ? {
        backgroundImage: `linear-gradient(90deg, ${tempShift.depColor}14 0%, rgba(255,255,255,0) 36%, rgba(255,255,255,0) 64%, ${tempShift.arrColor}17 100%)`,
      }
    : undefined;
  const thermalRuleStyle = tempShift
    ? {
        backgroundImage: `linear-gradient(90deg, ${tempShift.depColor} 0%, #d5d3d4 50%, ${tempShift.arrColor} 100%)`,
      }
    : undefined;

  return (
    <article className="w-full bg-white rounded-none rounded-br-[25px] border border-[var(--rule)] p-5 sm:p-7 transition-colors duration-300 hover:border-[var(--ink)] tabular-nums">
      {/* Carrier Row */}
      <div className="flex items-center justify-between pb-4 sm:pb-5">
        <ViewTransition name={`flight-carrier-${flight._id}`} share="vt-morph" default="none">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 flex-shrink-0">
              <AirlineLogo
                airlineName={flight.airlineName}
                iataCode={flight.airlineIata || flight.flightNumber.replace(/[^A-Za-z]/g, "").slice(0, 2)}
                logoUrl={flight.airlineLogoUrl}
                className="w-full h-full"
              />
            </div>
            <div>
              <h3 className="font-bold text-[15px] sm:text-[17px] text-[var(--ink)] leading-tight tracking-[-0.01em]">
                {flight.airlineName}
              </h3>
              <span className="text-xs font-medium text-[var(--muted)]">
                Flight {flight.flightNumber}
              </span>
            </div>
          </div>
        </ViewTransition>

        <span
          className={cn(
            "px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold border",
            isScheduled
              ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]"
              : "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]"
          )}
        >
          {flight.status}
        </span>
      </div>

      {/* Thermal Horizon Divider (fades from departure climate hue -> arrival climate hue) */}
      <div
        aria-hidden="true"
        style={thermalRuleStyle}
        className={cn("w-full", tempShift ? "h-[2px] opacity-80" : "h-px bg-[var(--rule)]")}
      />

      {/* Timetable & Thermal Trajectory Row */}
      <div
        style={thermalWashStyle}
        className="flex items-center justify-between gap-2.5 sm:gap-6 -mx-5 sm:-mx-7 px-5 sm:px-7 py-5 sm:py-7"
      >
        {/* Departure */}
        <div className="text-left flex-shrink-0">
          <div className="text-[24px] sm:text-[32px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
            {flight.departureTimeLocal}
          </div>
          <div className="text-xs sm:text-sm font-bold text-[var(--ink)] mt-1 sm:mt-1.5 flex items-baseline gap-1">
            <span>{flight.departureAirportIata}</span>
            {departureCity && (
              <span className="font-normal text-[var(--muted)] truncate max-w-[72px] sm:max-w-[140px]">
                · {departureCity}
              </span>
            )}
          </div>
          <div className="text-[11px] sm:text-xs text-[var(--muted)] mt-0.5 flex items-baseline gap-1.5">
            <span>{flight.departureDateLocal}</span>
            {tempShift && (
              <span
                style={{ color: tempShift.depColor }}
                className="font-bold"
              >
                {tempShift.depTempC}°C
              </span>
            )}
          </div>
        </div>

        {/* Fine Dashed Thermal Trajectory (DESIGN.md line-art language) */}
        <div className="flex-1 min-w-[70px] max-w-[320px] flex flex-col items-center px-1 sm:px-4">
          <div className="relative w-full h-8 sm:h-9">
            <svg
              viewBox="0 0 300 36"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="w-full h-full text-[var(--ink)] overflow-visible"
            >
              {tempShift && (
                <defs>
                  <linearGradient id={thermalGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={tempShift.depColor} />
                    <stop offset="100%" stopColor={tempShift.arrColor} />
                  </linearGradient>
                </defs>
              )}
              <path
                d="M 8 26 Q 150 4 292 26"
                fill="none"
                stroke={tempShift ? `url(#${thermalGradId})` : "currentColor"}
                strokeOpacity={tempShift ? "0.9" : "0.35"}
                strokeWidth={tempShift ? "1.6" : "1.25"}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div
              style={tempShift ? { borderColor: tempShift.depColor } : undefined}
              className="absolute left-0 top-[72%] -translate-y-1/2 w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full border-[1.75px] border-[var(--ink)] bg-white"
            />
            <div className="absolute left-1/2 top-[41.7%] -translate-x-1/2 -translate-y-1/2 bg-white px-1.5 sm:px-2 flex items-center justify-center">
              <AirplaneIcon className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-[var(--ink)] rotate-90" />
            </div>
            <div
              style={tempShift ? { backgroundColor: tempShift.arrColor } : undefined}
              className="absolute right-0 top-[72%] -translate-y-1/2 w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-[var(--ink)]"
            />
          </div>

          <span className="text-[11px] sm:text-xs font-medium text-[var(--muted)] mt-1 whitespace-nowrap">
            {formatMinutes(flight.durationMinutes)} · Non-stop
          </span>

          {tempShift && (
            <span
              title={`${tempShift.depTempC}°C in ${departureCity || flight.departureAirportIata} to ${tempShift.arrTempC}°C in ${arrivalCity || flight.arrivalAirportIata}${tempShift.isTypical ? " (seasonal average)" : ""}`}
              style={{
                color: Math.abs(tempShift.deltaC) >= 3 ? tempShift.arrColor : undefined,
              }}
              className={cn(
                "mt-0.5 text-[11px] font-semibold tracking-[-0.01em] whitespace-nowrap",
                Math.abs(tempShift.deltaC) < 3 && "text-[var(--muted)]"
              )}
            >
              {tempShift.deltaC >= 3
                ? `+${tempShift.deltaC}°C warmer`
                : tempShift.deltaC <= -3
                  ? `${tempShift.deltaC}°C cooler`
                  : "Similar climate"}
              {tempShift.isTypical ? " · Typical" : ""}
            </span>
          )}
        </div>

        {/* Arrival */}
        <div className="text-right flex-shrink-0">
          <div className="text-[24px] sm:text-[32px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
            {flight.arrivalTimeLocal}
          </div>
          <div className="text-xs sm:text-sm font-bold text-[var(--ink)] mt-1 sm:mt-1.5 flex items-baseline justify-end gap-1">
            <span>{flight.arrivalAirportIata}</span>
            {arrivalCity && (
              <span className="font-normal text-[var(--muted)] truncate max-w-[72px] sm:max-w-[140px]">
                · {arrivalCity}
              </span>
            )}
          </div>
          <div className="text-[11px] sm:text-xs text-[var(--muted)] mt-0.5 flex items-baseline justify-end gap-1.5">
            {tempShift && (
              <span
                style={{ color: tempShift.arrColor }}
                className="font-bold"
              >
                {tempShift.arrTempC}°C
              </span>
            )}
            <span>{arrivalDateDisplay}</span>
          </div>
        </div>
      </div>

      {/* Cabin Selection Matrix */}
      <div className="pt-4 sm:pt-5 border-t border-[var(--rule)]">
        <div className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em] mb-3">
          Select cabin &amp; baggage allowance
        </div>

        <div className={cn("grid gap-2.5 sm:gap-3", cabinGridClass)}>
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

      {/* Footer Conversion Row (DESIGN.md 48px primary pill) */}
      <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <p className="text-xs text-[var(--muted)] hidden sm:block">
          15-minute seat hold included before checkout.
        </p>

        <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto sm:ml-auto">
          <div className="text-left sm:text-right">
            <span className="text-[11px] sm:text-xs text-[var(--muted)] block">Total per traveler</span>
            <span className="text-[20px] sm:text-[24px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
              {formatCurrency(activeCabin?.price || 0)}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href={`/flights/${flight._id}`}
              prefetch={true}
              transitionTypes={["nav-forward"]}
              className="h-11 sm:h-12 px-4 sm:px-5 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] text-xs sm:text-[14px] font-bold hover:border-[var(--ink)] transition-colors inline-flex items-center gap-1.5"
            >
              <span>View details</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              disabled={isHolding}
              onClick={() => onSelectHold && onSelectHold(flight, selectedCabin)}
              className="h-11 sm:h-12 px-5 sm:px-6 rounded-full bg-[var(--ink)] text-white text-xs sm:text-[15px] font-bold hover:bg-[#303131] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait"
            >
              {isHolding ? "Reserving..." : holdButtonLabel || "Hold Seats"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
