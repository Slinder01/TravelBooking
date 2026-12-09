"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MinusIcon, PlusIcon, UsersIcon } from "@/components/ui/icons";
import { CabinClass, FlightDetail } from "@/types/flights";
import { toBackendCabinClass } from "@/lib/flights";
import { acquireSeatHold, handleHoldError } from "@/lib/flight-bookings-api";
import { cn, formatCurrency } from "@/lib/utils";

export function useFlightDetailHold(flight: FlightDetail, selectedCabinClass: CabinClass, passengers: number) {
  const router = useRouter();
  const [isHolding, setIsHolding] = useState<boolean>(false);

  const handleHold = async () => {
    if (flight._id.startsWith("fallback-")) {
      toast.info("Live booking requires connection to the reservation service");
      return;
    }

    try {
      setIsHolding(true);
      const booking = await acquireSeatHold({
        flightId: flight._id,
        cabinClass: toBackendCabinClass(selectedCabinClass),
        passengerCount: passengers,
      });

      toast.success("Seats reserved for 15 minutes");
      router.push(`/flights/checkout/${booking._id}`, {
        transitionTypes: ["nav-forward"],
      });
    } catch (err) {
      handleHoldError(err, router, window.location.pathname);
    } finally {
      setIsHolding(false);
    }
  };

  return { isHolding, handleHold };
}

export function CabinCardAvailability({ availableSeats, freeBags }: { availableSeats: number; freeBags?: number }) {
  const isSoldOut = availableSeats === 0;
  const isLow = availableSeats > 0 && availableSeats < 5;
  const colorClass = isSoldOut ? "text-[var(--status-alert)]" : isLow ? "text-[var(--status-hold)]" : "text-[var(--muted)]";
  const label = isSoldOut ? "Sold out" : `${availableSeats} seats left`;

  return (
    <div className="flex items-center justify-between mt-2 px-1 text-xs">
      <span className={cn("font-medium", colorClass)}>{label}</span>
      {freeBags !== undefined && <span className="text-[var(--muted)]">{freeBags} bag{freeBags > 1 ? "s" : ""} incl.</span>}
    </div>
  );
}

export function FlightReserveBar({
  cabinLabel,
  passengers,
  availableSeats,
  canBook,
  isScheduled,
  isHolding,
  totalPrice,
  onDecrement,
  onIncrement,
  onHold,
}: {
  cabinLabel: string;
  passengers: number;
  availableSeats: number;
  canBook: boolean;
  isScheduled: boolean;
  isHolding: boolean;
  totalPrice: number;
  onDecrement: () => void;
  onIncrement: () => void;
  onHold: () => void;
}) {
  const disabledLabel = !isScheduled
    ? "Flight Unavailable"
    : availableSeats === 0
    ? "Class Sold Out"
    : "Exceeds Available Seats";

  return (
    <div className="sticky bottom-4 z-20 w-full bg-white/95 backdrop-blur-md rounded-none rounded-br-[25px] border-2 border-[var(--ink)] p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 tabular-nums">
      <div className="flex items-center gap-3 w-full sm:w-auto">
        <div className="w-9 h-9 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] flex-shrink-0">
          <UsersIcon className="w-4 h-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-[var(--ink)]">Travelers</span>
          <span className="text-[11px] text-[var(--muted)]">{cabinLabel}</span>
        </div>
        <div className="flex items-center border border-[var(--rule)] rounded-full ml-auto sm:ml-2">
          <button
            type="button"
            aria-label="Decrease passenger count"
            disabled={passengers <= 1}
            onClick={onDecrement}
            className="w-8 h-8 flex items-center justify-center text-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[var(--panel-gray)] rounded-l-full"
          >
            <MinusIcon className="w-3.5 h-3.5" />
          </button>
          <span className="w-8 text-center text-sm font-bold text-[var(--ink)]">{passengers}</span>
          <button
            type="button"
            aria-label="Increase passenger count"
            disabled={passengers >= 9 || passengers >= availableSeats}
            onClick={onIncrement}
            className="w-8 h-8 flex items-center justify-center text-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[var(--panel-gray)] rounded-r-full"
          >
            <PlusIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
        <div className="text-left sm:text-right">
          <div className="text-xs text-[var(--muted)]">Total Fare</div>
          <div className="text-xl sm:text-2xl font-bold text-[var(--ink)]">{formatCurrency(totalPrice)}</div>
        </div>

        {canBook ? (
          <button
            type="button"
            disabled={isHolding}
            onClick={onHold}
            className="px-6 sm:px-8 py-3 bg-[var(--ink)] text-white text-sm font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors text-center disabled:opacity-50 disabled:cursor-wait cursor-pointer"
          >
            {isHolding ? "Reserving..." : "Continue to Seat Hold"}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="px-6 sm:px-8 py-3 bg-[var(--rule)] text-[var(--muted)] text-sm font-semibold rounded-full cursor-not-allowed"
          >
            {disabledLabel}
          </button>
        )}
      </div>
    </div>
  );
}
