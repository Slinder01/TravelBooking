"use client";

import type { ReactNode } from "react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { m } from "motion/react";
import {
  CheckIcon,
  ChildPassengerIcon,
  CloseIcon,
  InfantCareIcon,
  MinusIcon,
  PlusIcon,
  UserIcon,
} from "@/components/ui/icons";
import { CABIN_LABELS } from "@/lib/flights";
import { formatTravelerSummary } from "@/lib/flight-search-persistence";
import { useViewportPopoverShift } from "@/lib/use-viewport-popover";
import { CabinClass } from "@/types/flights";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export interface TravelersPopoverProps {
  adults: number;
  childrenCount: number;
  infants: number;
  cabinClass?: CabinClass;
  travelersPlacement: "top" | "bottom";
  align?: "left" | "right";
  showCabinSelection?: boolean;
  maxSeatedSeats?: number;
  onCountsChange: (next: { adults: number; childrenCount: number; infants: number }) => void;
  onCabinSelect?: (tier: CabinClass | undefined) => void;
  onClose: () => void;
}

const CABIN_TIERS: { tier: CabinClass | undefined; label: string; desc: string }[] = [
  { tier: undefined, label: "All cabins", desc: "Compare every available class" },
  { tier: "ECONOMY", label: "Economy", desc: "Standard seating" },
  { tier: "PREMIUM_ECONOMY", label: "Premium Economy", desc: "Extra legroom & perks" },
  { tier: "BUSINESS", label: "Business Class", desc: "Lie-flat beds & lounge" },
  { tier: "FIRST", label: "First Class", desc: "Private suites & dining" },
];

function TravelerStepperRow({
  icon,
  label,
  subtitle,
  value,
  min,
  max,
  compact,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  subtitle: string;
  value: number;
  min: number;
  max: number;
  compact?: boolean;
  onChange: (next: number) => void;
}) {
  const btnSize = compact ? "w-7 h-7" : "w-9 h-9";
  const iconSize = compact ? "w-3 h-3" : "w-3.5 h-3.5";

  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] flex-shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold text-[var(--ink)] leading-tight">{label}</div>
          <div className="text-[11px] text-[var(--muted)] mt-0.5 truncate">{subtitle}</div>
        </div>
      </div>
      <div className="flex items-center gap-2 bg-[var(--panel-gray)]/70 border border-[var(--rule)] p-1 rounded-full">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className={cn(
            btnSize,
            "rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed transition-[transform,border-color] duration-150 active:scale-90 disabled:active:scale-100 cursor-pointer"
          )}
        >
          <MinusIcon className={iconSize} />
        </button>
        <m.span
          key={value}
          initial={{ scale: 0.85, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          className="w-6 text-center font-bold text-sm tabular-nums"
        >
          {value}
        </m.span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${label.toLowerCase()}`}
          className={cn(
            btnSize,
            "rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed transition-[transform,border-color] duration-150 active:scale-90 disabled:active:scale-100 cursor-pointer"
          )}
        >
          <PlusIcon className={iconSize} />
        </button>
      </div>
    </div>
  );
}

export function TravelersPopover({
  adults,
  childrenCount,
  infants,
  cabinClass,
  travelersPlacement,
  align = "right",
  showCabinSelection = true,
  maxSeatedSeats = 9,
  onCountsChange,
  onCabinSelect,
  onClose,
}: TravelersPopoverProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const lenis = useLenis();
  const { ref: desktopPopoverRef, shiftX } = useViewportPopoverShift<HTMLDivElement>();

  useEffect(() => {
    if (typeof window === "undefined" || window.innerWidth >= 640) return;
    lenis?.stop();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      lenis?.start();
      document.body.style.overflow = prevOverflow;
    };
  }, [lenis]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const seatCap = Math.min(9, Math.max(1, maxSeatedSeats));

  const updateAdults = (nextAdults: number) => {
    const clampedAdults = Math.min(seatCap - childrenCount, Math.max(1, nextAdults));
    onCountsChange({
      adults: clampedAdults,
      childrenCount,
      infants: Math.min(infants, clampedAdults),
    });
  };

  const updateChildren = (nextChildren: number) => {
    onCountsChange({
      adults,
      childrenCount: Math.min(seatCap - adults, Math.max(0, nextChildren)),
      infants,
    });
  };

  const updateInfants = (nextInfants: number) => {
    onCountsChange({
      adults,
      childrenCount,
      infants: Math.min(adults, Math.max(0, nextInfants)),
    });
  };

  const stepperList = (compact: boolean) => (
    <div className="divide-y divide-[var(--rule)] border-b border-[var(--rule)] pb-2">
      <TravelerStepperRow
        icon={<UserIcon className="w-4 h-4" />}
        label="Adults"
        subtitle="Age 12 and above"
        value={adults}
        min={1}
        max={seatCap - childrenCount}
        compact={compact}
        onChange={updateAdults}
      />
      <TravelerStepperRow
        icon={<ChildPassengerIcon className="w-4 h-4" />}
        label="Children"
        subtitle="Age 2–11 · Assigned seat"
        value={childrenCount}
        min={0}
        max={seatCap - adults}
        compact={compact}
        onChange={updateChildren}
      />
      <TravelerStepperRow
        icon={<InfantCareIcon className="w-4 h-4" />}
        label="Infants"
        subtitle="Under 2 · Lap seat (10% fare)"
        value={infants}
        min={0}
        max={adults}
        compact={compact}
        onChange={updateInfants}
      />
    </div>
  );

  const mobileContent = (
    <div data-search-portal="true" className="sm:hidden">
      <m.button
        type="button"
        tabIndex={-1}
        aria-label="Close travelers and cabin selector"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="fixed inset-0 bg-[var(--ink)]/50 backdrop-blur-sm z-[100] border-0 p-0 cursor-pointer w-full h-full"
      />

      <m.div
        role="dialog"
        aria-modal="true"
        aria-label="Travelers and cabin class selector"
        data-lenis-prevent
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 320 }}
        className="fixed inset-x-0 bottom-0 z-[101] bg-white text-[var(--ink)] border-t border-[var(--rule)] p-5 rounded-t-[28px] pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[88vh] overflow-y-auto"
      >
        <div className="w-10 h-1 bg-[var(--rule)] rounded-full mx-auto mb-3.5" />

        <div className="flex items-center justify-between pb-3.5 mb-2 border-b border-[var(--rule)]">
          <div>
            <span className="text-base font-bold text-[var(--ink)] tracking-tight">
              Travelers &amp; Cabin
            </span>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Max 9 seats · 1 infant per adult
            </p>
          </div>
          <button
            type="button"
            aria-label="Close travelers and cabin selector"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] transition-colors cursor-pointer"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {stepperList(false)}

        {showCabinSelection && (
          <div className="pt-4">
            <div className="text-xs font-semibold text-[var(--muted)] mb-2.5">
              Cabin class
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {CABIN_TIERS.map(({ tier, label, desc }) => {
                const isSelected = cabinClass === tier;
                return (
                  <button
                    key={tier ?? "ALL"}
                    type="button"
                    onClick={() => onCabinSelect?.(tier)}
                    className={cn(
                      "p-3 border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[76px]",
                      tier === undefined && "col-span-2 min-h-[60px]",
                      isSelected
                        ? "bg-[var(--ink)] text-white border-[var(--ink)] rounded-none rounded-br-[14px]"
                        : "bg-white hover:bg-[var(--panel-gray)]/60 border-[var(--rule)] text-[var(--ink)] rounded-none"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold leading-tight">{label}</span>
                      {isSelected && <CheckIcon className="w-3.5 h-3.5 flex-shrink-0 text-white" />}
                    </div>
                    <span
                      className={cn(
                        "text-[10.5px] mt-1.5 leading-snug line-clamp-1",
                        isSelected ? "text-white/70" : "text-[var(--muted)]"
                      )}
                    >
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full mt-5 h-11 bg-[var(--ink)] hover:bg-[#303131] active:scale-[0.99] text-white text-xs font-bold rounded-full transition-colors cursor-pointer flex items-center justify-center gap-1.5"
        >
          <span>Confirm</span>
          <span className="opacity-40">·</span>
          <span>
            {formatTravelerSummary({ adults, children: childrenCount, infants })}
          </span>
          {showCabinSelection && (
            <>
              <span className="opacity-40">·</span>
              <span>{cabinClass ? CABIN_LABELS[cabinClass] : "All cabins"}</span>
            </>
          )}
        </button>
      </m.div>
    </div>
  );

  return (
    <>
      {isMounted && createPortal(mobileContent, document.body)}

      <div
        ref={desktopPopoverRef}
        style={shiftX !== 0 ? { transform: `translateX(${shiftX}px)` } : undefined}
        className={cn(
          "hidden sm:block absolute z-50 w-[356px] max-w-[calc(100vw-2rem)]",
          align === "left" ? "left-0" : "right-0",
          travelersPlacement === "bottom" ? "top-full mt-2.5" : "bottom-full mb-2.5"
        )}
      >
        <m.div
          role="dialog"
          aria-label="Travelers and cabin class selector"
          data-lenis-prevent
          initial={{ opacity: 0, y: travelersPlacement === "bottom" ? -8 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: travelersPlacement === "bottom" ? -8 : 8 }}
          transition={{ duration: 0.16 }}
          className="bg-white text-[var(--ink)] border border-[var(--ink)] p-5 rounded-none rounded-br-[25px] max-h-[min(78vh,520px)] overflow-y-auto"
        >
          {stepperList(true)}

          {showCabinSelection && (
            <div className="pt-3.5">
              <div className="text-xs font-semibold text-[var(--muted)] mb-2">
                Cabin class
              </div>
              <div className="flex flex-col gap-1.5">
                {CABIN_TIERS.map(({ tier, label, desc }) => {
                  const isSelected = cabinClass === tier;
                  return (
                    <button
                      key={tier ?? "ALL"}
                      type="button"
                      onClick={() => onCabinSelect?.(tier)}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 text-left transition-all cursor-pointer",
                        isSelected
                          ? "bg-[var(--ink)] text-white rounded-none rounded-br-[12px]"
                          : "bg-white hover:bg-[var(--panel-gray)] text-[var(--ink)] rounded-none"
                      )}
                    >
                      <div>
                        <div className="text-xs font-semibold leading-tight">{label}</div>
                        <div
                          className={cn(
                            "text-[10px] mt-0.5",
                            isSelected ? "text-white/70" : "text-[var(--muted)]"
                          )}
                        >
                          {desc}
                        </div>
                      </div>
                      {isSelected && <CheckIcon className="w-3.5 h-3.5 flex-shrink-0 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full mt-4 h-10 bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold rounded-full transition-colors cursor-pointer"
          >
            Done
          </button>
        </m.div>
      </div>
    </>
  );
}
