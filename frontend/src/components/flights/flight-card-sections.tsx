"use client";

import { ViewTransition } from "react";
import Link from "next/link";
import { m } from "motion/react";
import { AirplaneIcon, RestartIcon } from "@/components/ui/icons";
import { KINETIC_TAP_SPRING, KineticTakeoffArrow } from "@/components/ui/micro-interactions";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { calculateGroupFare, formatTravelerSummary } from "@/lib/flight-search-persistence";
import type { FlightTemperatureDelta } from "@/lib/route-weather";
import { CabinClass, Flight } from "@/types/flights";
import { cn, formatMinutes } from "@/lib/utils";
import { useCurrency } from "@/components/providers/currency-provider";

export function FlightCardHeader({ flight }: { flight: Flight }) {
  const isScheduled = flight.status === "Scheduled";
  return (
    <div className="flex items-center justify-between pb-4 sm:pb-5">
      <ViewTransition name={`flight-carrier-${flight._id}`} share="vt-morph" default="none">
        <div className="flex items-center gap-3 sm:gap-3.5">
          <div className="w-8 h-8 sm:w-10 sm:h-10 flex-shrink-0">
            <AirlineLogo
              airlineName={flight.airlineName}
              iataCode={
                flight.airlineIata || flight.flightNumber.replace(/[^A-Za-z]/g, "").slice(0, 2)
              }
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
  );
}

function ThermalDeltaBadge({
  tempShift,
  departureCity,
  arrivalCity,
  departureIata,
  arrivalIata,
}: {
  tempShift: FlightTemperatureDelta;
  departureCity?: string;
  arrivalCity?: string;
  departureIata: string;
  arrivalIata: string;
}) {
  const label =
    tempShift.deltaC >= 3
      ? `+${tempShift.deltaC}°C warmer`
      : tempShift.deltaC <= -3
        ? `${tempShift.deltaC}°C cooler`
        : "Similar climate";

  return (
    <span
      title={`${tempShift.depTempC}°C in ${departureCity || departureIata} to ${tempShift.arrTempC}°C in ${arrivalCity || arrivalIata}${tempShift.isTypical ? " (seasonal average)" : ""}`}
      style={{
        color: Math.abs(tempShift.deltaC) >= 3 ? tempShift.arrColor : undefined,
      }}
      className={cn(
        "mt-0.5 text-[11px] font-semibold tracking-[-0.01em] whitespace-nowrap",
        Math.abs(tempShift.deltaC) < 3 && "text-[var(--muted)]"
      )}
    >
      {label}
      {tempShift.isTypical ? " · Typical" : ""}
    </span>
  );
}

export function FlightTrajectoryRow({
  flight,
  departureCity,
  arrivalCity,
  arrivalDateDisplay,
  tempShift,
  thermalGradId,
}: {
  flight: Flight;
  departureCity?: string;
  arrivalCity?: string;
  arrivalDateDisplay: string;
  tempShift: FlightTemperatureDelta | null;
  thermalGradId: string;
}) {
  const thermalWashStyle = tempShift
    ? {
        backgroundImage: `linear-gradient(90deg, ${tempShift.depColor}14 0%, rgba(255,255,255,0) 36%, rgba(255,255,255,0) 64%, ${tempShift.arrColor}17 100%)`,
      }
    : undefined;

  return (
    <div
      style={thermalWashStyle}
      className="flex items-center justify-between gap-2.5 sm:gap-6 -mx-5 sm:-mx-7 px-5 sm:px-7 py-5 sm:py-7"
    >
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
            <span style={{ color: tempShift.depColor }} className="font-bold">
              {tempShift.depTempC}°C
            </span>
          )}
        </div>
      </div>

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
          <ThermalDeltaBadge
            tempShift={tempShift}
            departureCity={departureCity}
            arrivalCity={arrivalCity}
            departureIata={flight.departureAirportIata}
            arrivalIata={flight.arrivalAirportIata}
          />
        )}
      </div>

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
            <span style={{ color: tempShift.arrColor }} className="font-bold">
              {tempShift.arrTempC}°C
            </span>
          )}
          <span>{arrivalDateDisplay}</span>
        </div>
      </div>
    </div>
  );
}

export function FlightCardFooter({
  flight,
  selectedCabin,
  unitPrice,
  travelerCounts,
  onSelectHold,
  holdButtonLabel,
  isHolding,
}: {
  flight: Flight;
  selectedCabin: CabinClass;
  unitPrice: number;
  travelerCounts?: { adults: number; children: number; infants: number };
  onSelectHold?: (flight: Flight, selectedCabin: CabinClass) => void;
  holdButtonLabel?: string;
  isHolding?: boolean;
}) {
  const { formatPrice } = useCurrency();
  const counts = travelerCounts ?? { adults: 1, children: 0, infants: 0 };
  const fare = calculateGroupFare(unitPrice, counts);
  const detailQuery = new URLSearchParams({
    adults: String(counts.adults),
    children: String(counts.children),
    infants: String(counts.infants),
    cabinClass: selectedCabin,
  }).toString();

  return (
    <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
      <p className="text-xs text-[var(--muted)] hidden sm:block">
        10-minute seat hold included before checkout.
      </p>

      <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto sm:ml-auto">
        <div className="text-left sm:text-right">
          <span className="text-[11px] sm:text-xs text-[var(--muted)] block">
            {fare.totalTravelers > 1
              ? `Total (${formatTravelerSummary(counts, true)})`
              : "Total per traveler"}
          </span>
          <span className="text-[20px] sm:text-[24px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
            {formatPrice(fare.totalFare)}
          </span>
          {fare.totalTravelers > 1 && (
            <span className="text-[10.5px] text-[var(--muted)] block mt-1">
              {formatPrice(unitPrice)} / seat
              {counts.infants > 0 ? ` · ${formatPrice(fare.infantUnitPrice)} / infant` : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`/flights/${flight._id}?${detailQuery}`}
            prefetch={true}
            transitionTypes={["nav-forward"]}
            className="group h-11 sm:h-12 px-4 sm:px-5 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] text-xs sm:text-[14px] font-bold [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--ink)] active:scale-[0.95] transition-[transform,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] inline-flex items-center gap-1.5"
          >
            <span>View details</span>
            <KineticTakeoffArrow className="w-3.5 h-3.5" />
          </Link>

          <m.button
            type="button"
            disabled={isHolding}
            onClick={() => onSelectHold?.(flight, selectedCabin)}
            whileTap={{ scale: 0.94 }}
            transition={KINETIC_TAP_SPRING}
            className="group h-11 sm:h-12 px-5 sm:px-6 rounded-full bg-[var(--ink)] text-white text-xs sm:text-[15px] font-bold [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#303131] transition-colors cursor-pointer select-none disabled:opacity-50 disabled:cursor-wait inline-flex items-center gap-2"
          >
            {isHolding && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{isHolding ? "Reserving..." : holdButtonLabel || "Hold Seats"}</span>
            {!isHolding && <KineticTakeoffArrow className="w-4 h-4 text-white" />}
          </m.button>
        </div>
      </div>
    </div>
  );
}
