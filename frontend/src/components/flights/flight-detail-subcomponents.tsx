"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { CaretDownIcon, UserIcon, UsersIcon } from "@/components/ui/icons";
import { TravelersPopover } from "@/components/flights/travelers-popover";
import { formatTravelerSummary } from "@/lib/flight-search-persistence";
import { CabinClass, FlightDetail } from "@/types/flights";
import { toBackendCabinClass } from "@/lib/flights";
import { acquireSeatHold, handleHoldError } from "@/lib/flight-bookings-api";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/components/providers/currency-provider";

export function useFlightDetailHold(
  flight: FlightDetail,
  selectedCabinClass: CabinClass,
  passengers: number,
  adults = passengers,
  childrenCount = 0,
  infants = 0
) {
  const router = useRouter();
  const [isHolding, setIsHolding] = useState<boolean>(false);

  const handleHold = async () => {
    if (flight._id.startsWith("fallback-")) {
      toast.info("Live booking requires connection to the reservation service", {
        id: "flight-hold-status",
      });
      return;
    }

    try {
      setIsHolding(true);
      const booking = await acquireSeatHold({
        flightId: flight._id,
        cabinClass: toBackendCabinClass(selectedCabinClass),
        passengerCount: passengers,
        adults,
        children: childrenCount,
        infants,
      });

      toast.success("Seats reserved for 10 minutes", {
        id: "flight-hold-status",
      });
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
  cabinClass,
  cabinLabel,
  adults,
  childrenCount,
  infants,
  availableSeats,
  canBook,
  isScheduled,
  isHolding,
  totalPrice,
  onChangeCounts,
  onCabinSelect,
  onHold,
}: {
  cabinClass: CabinClass;
  cabinLabel: string;
  adults: number;
  childrenCount: number;
  infants: number;
  availableSeats: number;
  canBook: boolean;
  isScheduled: boolean;
  isHolding: boolean;
  totalPrice: number;
  onChangeCounts: (next: { adults: number; childrenCount: number; infants: number }) => void;
  onCabinSelect: (tier: CabinClass) => void;
  onHold: () => void;
}) {
  const { formatPrice } = useCurrency();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (triggerRef.current && triggerRef.current.contains(target)) return;
      if (target.closest('[data-search-portal="true"], [role="dialog"]')) return;
      setIsPopoverOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const totalTravelers = adults + childrenCount + infants;
  const maxSeatLimit = availableSeats > 0 ? Math.min(9, availableSeats) : 9;
  const disabledLabel = !isScheduled
    ? "Flight Unavailable"
    : availableSeats === 0
    ? "Class Sold Out"
    : "Exceeds Available Seats";

  return (
    <div
      className={cn(
        "relative w-full bg-white rounded-none rounded-br-[25px] border-2 border-[var(--ink)] p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 tabular-nums",
        isPopoverOpen ? "z-40" : "z-20"
      )}
    >
      <div ref={triggerRef} className="relative w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setIsPopoverOpen((prev) => !prev)}
          className={cn(
            "w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-2.5 px-4 py-2.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer",
            isPopoverOpen
              ? "bg-[var(--ink)] text-white border-[var(--ink)]"
              : "bg-[var(--panel-gray)]/70 text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
          )}
        >
          {totalTravelers === 1 ? (
            <UserIcon className="w-4 h-4 flex-shrink-0" />
          ) : (
            <UsersIcon className="w-4 h-4 flex-shrink-0" />
          )}
          <span className="truncate">
            {formatTravelerSummary({ adults, children: childrenCount, infants })}
          </span>
          <span className="opacity-35">/</span>
          <span className="font-bold whitespace-nowrap">{cabinLabel}</span>
          <m.div
            animate={{ rotate: isPopoverOpen ? 180 : 0 }}
            transition={{ duration: 0.18 }}
            className="flex-shrink-0"
          >
            <CaretDownIcon className="w-3.5 h-3.5 opacity-60" />
          </m.div>
        </button>

        <AnimatePresence>
          {isPopoverOpen && (
            <TravelersPopover
              adults={adults}
              childrenCount={childrenCount}
              infants={infants}
              cabinClass={cabinClass}
              travelersPlacement="top"
              align="left"
              showCabinSelection={false}
              maxSeatedSeats={maxSeatLimit}
              onCountsChange={onChangeCounts}
              onCabinSelect={(tier) => {
                if (tier) onCabinSelect(tier);
              }}
              onClose={() => setIsPopoverOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
        <div className="text-left sm:text-right">
          <div className="text-xs text-[var(--muted)]">
            {infants > 0 ? "Total Fare · Incl. 10% infant lap fare" : "Total Fare"}
          </div>
          <div className="text-xl sm:text-2xl font-bold text-[var(--ink)]">
            {formatPrice(totalPrice)}
          </div>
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
