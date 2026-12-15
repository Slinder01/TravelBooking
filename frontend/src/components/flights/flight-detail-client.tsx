"use client";

import { useState, ViewTransition } from "react";
import { AirplaneIcon } from "@/components/ui/icons";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { CabinTierCard } from "@/components/flights/cabin-tier-card";
import { FlightPolicyPanel } from "@/components/flights/flight-policy-panel";
import {
  CabinCardAvailability,
  FlightReserveBar,
  useFlightDetailHold,
} from "@/components/flights/flight-detail-subcomponents";
import { CabinClass, FlightDetail } from "@/types/flights";
import { CABIN_LABELS } from "@/lib/flights";
import { calculateGroupFare } from "@/lib/flight-search-persistence";
import { cn, formatMinutes } from "@/lib/utils";

interface FlightDetailClientProps {
  flight: FlightDetail;
  initialAdults?: number;
  initialChildren?: number;
  initialInfants?: number;
  initialCabinClass?: CabinClass;
}

export function FlightDetailClient({
  flight,
  initialAdults = 1,
  initialChildren = 0,
  initialInfants = 0,
  initialCabinClass,
}: FlightDetailClientProps) {
  const resolveInitialCabin = (): CabinClass => {
    if (
      initialCabinClass &&
      flight.cabins.some((c) => c.cabinClass === initialCabinClass)
    ) {
      return initialCabinClass;
    }
    if (
      flight.cheapestCabin &&
      flight.cabins.some((c) => c.cabinClass === flight.cheapestCabin)
    ) {
      return flight.cheapestCabin;
    }
    return flight.cabins[0]?.cabinClass || "ECONOMY";
  };

  const [selectedCabinClass, setSelectedCabinClass] = useState<CabinClass>(resolveInitialCabin);
  const [adults, setAdults] = useState<number>(initialAdults);
  const [childrenCount, setChildrenCount] = useState<number>(initialChildren);
  const [infants, setInfants] = useState<number>(initialInfants);
  const passengers = adults + childrenCount;

  const activeCabin =
    flight.cabins.find((c) => c.cabinClass === selectedCabinClass) || flight.cabins[0];
  const resolvedCabinClass = activeCabin?.cabinClass || selectedCabinClass;

  const { isHolding, handleHold } = useFlightDetailHold(
    flight,
    resolvedCabinClass,
    passengers,
    adults,
    childrenCount,
    infants
  );
  const isScheduled = flight.status === "Scheduled";
  const availableSeats = activeCabin?.availableSeats ?? 0;
  const canBook = isScheduled && availableSeats >= passengers;
  const fare = calculateGroupFare(activeCabin?.price || 0, {
    adults,
    children: childrenCount,
    infants,
  });
  const totalPrice = fare.totalFare;

  return (
    <div className="space-y-10">
      <section aria-label="Flight Itinerary" className="w-full bg-white rounded-none rounded-br-[25px] border border-[var(--rule)] p-6 sm:p-10 tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--rule)]">
          <ViewTransition name={`flight-carrier-${flight._id}`} share="vt-morph" default="none">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 flex-shrink-0">
                <AirlineLogo
                  airlineName={flight.airlineName}
                  iataCode={flight.airlineIata || flight.flightNumber.slice(0, 2)}
                  logoUrl={flight.airlineLogoUrl}
                  className="w-full h-full"
                />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--ink)] tracking-[-0.02em]">{flight.airlineName}</h1>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-[var(--muted)]">
                  <span className="font-semibold text-[var(--ink)]">Flight {flight.flightNumber}</span>
                  <span>•</span>
                  <span>{flight.departureDateLocal}</span>
                </div>
              </div>
            </div>
          </ViewTransition>
          <span className={cn(
            "px-3.5 py-1.5 rounded-full text-xs font-semibold border",
            isScheduled
              ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)]"
              : "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]"
          )}>
            {flight.status}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-6 py-8 border-b border-[var(--rule)]">
          <div className="text-left">
            <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">{flight.departureTimeLocal}</div>
            <div className="text-base sm:text-lg font-bold text-[var(--ink)] mt-1">{flight.departureAirportIata} — {flight.departureAirport.name}</div>
            <div className="text-xs text-[var(--muted)] mt-0.5">{flight.departureAirport.city}, {flight.departureAirport.country}</div>
            <div className="text-[11px] font-medium text-[var(--muted)] mt-1">Timezone: {flight.departureAirport.timezone}</div>
          </div>

          <div className="flex flex-col items-center justify-center px-4">
            <span className="text-xs font-medium text-[var(--muted)] mb-2">{formatMinutes(flight.durationMinutes)} · Non-stop</span>
            <div className="relative w-48 sm:w-64 h-8 flex items-center justify-center">
              <svg viewBox="0 0 200 24" className="w-full h-6 text-[var(--muted)]">
                <path d="M 10 18 Q 100 2 190 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
              </svg>
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-[var(--ink)]">
                <AirplaneIcon className="w-4 h-4 rotate-90" />
              </div>
            </div>
          </div>

          <div className="text-left md:text-right">
            <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">{flight.arrivalTimeLocal}</div>
            <div className="text-base sm:text-lg font-bold text-[var(--ink)] mt-1">{flight.arrivalAirportIata} — {flight.arrivalAirport.name}</div>
            <div className="text-xs text-[var(--muted)] mt-0.5">{flight.arrivalAirport.city}, {flight.arrivalAirport.country}</div>
            <div className="text-[11px] font-medium text-[var(--muted)] mt-1">Timezone: {flight.arrivalAirport.timezone}</div>
          </div>
        </div>

        <div className="pt-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">Select Cabin Experience</h2>
            <span className="text-xs text-[var(--muted)]">{flight.cabins.length} classes available on this aircraft</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {flight.cabins.map((cabin) => (
              <div key={cabin.cabinClass} className="flex flex-col">
                <CabinTierCard
                  cabin={cabin}
                  label={CABIN_LABELS[cabin.cabinClass] || cabin.cabinClass}
                  isSelected={cabin.cabinClass === resolvedCabinClass}
                  onSelect={() => setSelectedCabinClass(cabin.cabinClass)}
                />
                <CabinCardAvailability availableSeats={cabin.availableSeats} freeBags={cabin.freeBaggageBags} />
                {cabin.availableSeats > 0 && cabin.availableSeats < passengers && (
                  <span className="text-[11px] text-[var(--status-alert)] px-1 mt-0.5">Fewer seats than selected passengers</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <FlightPolicyPanel baggagePolicy={flight.baggagePolicy} cancellationPolicy={flight.cancellationPolicy} />
      </section>

      <FlightReserveBar
        cabinClass={resolvedCabinClass}
        cabinLabel={CABIN_LABELS[resolvedCabinClass]}
        adults={adults}
        childrenCount={childrenCount}
        infants={infants}
        availableSeats={availableSeats}
        canBook={canBook}
        isScheduled={isScheduled}
        isHolding={isHolding}
        totalPrice={totalPrice}
        onChangeCounts={({ adults: nextA, childrenCount: nextC, infants: nextI }) => {
          setAdults(nextA);
          setChildrenCount(nextC);
          setInfants(nextI);
        }}
        onCabinSelect={setSelectedCabinClass}
        onHold={handleHold}
      />
    </div>
  );
}
