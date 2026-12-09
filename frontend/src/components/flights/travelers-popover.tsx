"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { m } from "motion/react";
import { CheckIcon, PlusIcon, MinusIcon, CloseIcon } from "@/components/ui/icons";
import { CABIN_LABELS } from "@/lib/flights";
import { CabinClass } from "@/types/flights";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export interface TravelersPopoverProps {
  passengers: number;
  cabinClass: CabinClass;
  travelersPlacement: "top" | "bottom";
  onPassengersChange: (count: number) => void;
  onCabinSelect: (tier: CabinClass) => void;
  onClose: () => void;
}

const CABIN_TIERS: { tier: CabinClass; label: string; desc: string }[] = [
  { tier: "ECONOMY", label: "Economy", desc: "Standard seating" },
  { tier: "PREMIUM_ECONOMY", label: "Premium Economy", desc: "Extra legroom & perks" },
  { tier: "BUSINESS", label: "Business Class", desc: "Lie-flat beds & lounge" },
  { tier: "FIRST", label: "First Class", desc: "Private suites & dining" },
];

export function TravelersPopover({
  passengers,
  cabinClass,
  travelersPlacement,
  onPassengersChange,
  onCabinSelect,
  onClose,
}: TravelersPopoverProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const lenis = useLenis();

  // Mobile Lenis scroll-lock to prevent background canvas jitter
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

  // Escape key listener for accessible dismissal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const mobileContent = (
    <div data-search-portal="true" className="sm:hidden">
      {/* Backdrop with frosted blur */}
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

      {/* iOS-Grade Anchored Bottom Sheet */}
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
        {/* Native Pull Handle Indicator */}
        <div className="w-10 h-1 bg-[var(--rule)] rounded-full mx-auto mb-3.5" />

        {/* Drawer Header */}
        <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-[var(--rule)]">
          <div>
            <span className="text-base font-bold text-[var(--ink)] tracking-tight">
              Travelers &amp; Cabin
            </span>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Select passenger count and seating class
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

        {/* Passenger Stepper Section */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--rule)]">
          <div>
            <div className="text-sm font-bold text-[var(--ink)]">Adults</div>
            <div className="text-xs text-[var(--muted)] mt-0.5">Age 12 and above</div>
          </div>
          <div className="flex items-center gap-2 bg-[var(--panel-gray)]/70 border border-[var(--rule)] p-1 rounded-full">
            <button
              type="button"
              onClick={() => onPassengersChange(Math.max(1, passengers - 1))}
              disabled={passengers <= 1}
              aria-label="Decrease passengers"
              className="w-9 h-9 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer active:scale-95"
            >
              <MinusIcon className="w-3.5 h-3.5" />
            </button>
            <span className="w-8 text-center font-bold text-sm tabular-nums">{passengers}</span>
            <button
              type="button"
              onClick={() => onPassengersChange(Math.min(9, passengers + 1))}
              disabled={passengers >= 9}
              aria-label="Increase passengers"
              className="w-9 h-9 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer active:scale-95"
            >
              <PlusIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Cabin Class Selection: 2x2 Segmented Grid */}
        <div className="pt-4">
          <div className="text-xs font-semibold text-[var(--muted)] mb-2.5">
            Cabin class
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {CABIN_TIERS.map(({ tier, label, desc }) => {
              const isSelected = cabinClass === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onCabinSelect(tier)}
                  className={cn(
                    "p-3 border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[76px]",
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

        {/* Dynamic Confirmation CTA */}
        <button
          type="button"
          onClick={onClose}
          className="w-full mt-5 h-11 bg-[var(--ink)] hover:bg-[#303131] active:scale-[0.99] text-white text-xs font-bold rounded-full transition-colors cursor-pointer flex items-center justify-center gap-1.5"
        >
          <span>Confirm</span>
          <span className="opacity-40">·</span>
          <span>
            {passengers} {passengers > 1 ? "Travelers" : "Traveler"}
          </span>
          <span className="opacity-40">·</span>
          <span>{CABIN_LABELS[cabinClass]}</span>
        </button>
      </m.div>
    </div>
  );

  return (
    <>
      {/* Mobile Rendering via React Portal */}
      {isMounted && createPortal(mobileContent, document.body)}

      {/* Desktop Popover (Anchored cleanly to trigger) */}
      <m.div
        role="dialog"
        aria-label="Travelers and cabin class selector"
        data-lenis-prevent
        initial={{ opacity: 0, y: travelersPlacement === "bottom" ? -8 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: travelersPlacement === "bottom" ? -8 : 8 }}
        transition={{ duration: 0.16 }}
        className={cn(
          "hidden sm:block absolute right-0 z-50 w-80 bg-white text-[var(--ink)] border border-[var(--ink)] p-5 rounded-none rounded-br-[25px]",
          travelersPlacement === "bottom" ? "top-full mt-2.5" : "bottom-full mb-2.5"
        )}
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-[var(--rule)]">
          <div>
            <div className="text-xs font-medium text-[var(--muted)]">Passengers</div>
            <div className="text-sm font-bold text-[var(--ink)] mt-0.5">Adult travelers</div>
          </div>
          <div className="flex items-center gap-2 bg-[var(--panel-gray)]/70 border border-[var(--rule)] p-1 rounded-full">
            <button
              type="button"
              onClick={() => onPassengersChange(Math.max(1, passengers - 1))}
              disabled={passengers <= 1}
              aria-label="Decrease passengers"
              className="w-7 h-7 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center hover:border-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <MinusIcon className="w-3 h-3" />
            </button>
            <span className="w-6 text-center font-bold text-sm tabular-nums">{passengers}</span>
            <button
              type="button"
              onClick={() => onPassengersChange(Math.min(9, passengers + 1))}
              disabled={passengers >= 9}
              aria-label="Increase passengers"
              className="w-7 h-7 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center hover:border-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <PlusIcon className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="pt-3.5">
          <div className="text-xs font-semibold text-[var(--muted)] mb-2">
            Cabin class
          </div>
          <div className="flex flex-col gap-1.5">
            {CABIN_TIERS.map(({ tier, label, desc }) => {
              const isSelected = cabinClass === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onCabinSelect(tier)}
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

        <button
          type="button"
          onClick={onClose}
          className="w-full mt-4 h-10 bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold rounded-full transition-colors cursor-pointer"
        >
          Done
        </button>
      </m.div>
    </>
  );
}
