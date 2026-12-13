"use client";

import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { m, AnimatePresence } from "motion/react";
import { CloseIcon } from "@/components/ui/icons";
import { Flight } from "@/types/flights";
import { FilterState, FlightFilterGroups } from "@/components/flights/flight-filter-groups";

const emptySubscribe = () => () => {};

export interface FlightFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  flights: Flight[];
  filters: FilterState;
  onFilterChange: (newFilters: FilterState) => void;
  onReset: () => void;
  priceBounds: { min: number; max: number };
  filteredCount: number;
}

export function FlightFilterDrawer({
  isOpen,
  onClose,
  flights,
  filters,
  onFilterChange,
  onReset,
  priceBounds,
  filteredCount,
}: FlightFilterDrawerProps) {
  const lenis = useLenis();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const handleClose = useEffectEvent(() => {
    onClose();
  });

  useEffect(() => {
    if (!isOpen) return;

    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
      clearTimeout(timer);
    };
  }, [isOpen, lenis]);

  const activeMaxPrice =
    filters.maxPrice !== null
      ? Math.min(Math.max(filters.maxPrice, priceBounds.min), priceBounds.max)
      : priceBounds.max;
  const activeMinPrice =
    filters.minPrice !== null
      ? Math.min(Math.max(filters.minPrice, priceBounds.min), activeMaxPrice)
      : priceBounds.min;

  const hasActiveFilters =
    filters.directOnly ||
    filters.selectedAirlines.length > 0 ||
    filters.selectedCabins.length > 0 ||
    activeMinPrice > priceBounds.min ||
    activeMaxPrice < priceBounds.max ||
    filters.timeOfDay.length > 0;

  if (!isMounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end">
          <m.button
            type="button"
            tabIndex={-1}
            aria-label="Close filters drawer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--ink)]/55 backdrop-blur-sm cursor-pointer border-0 p-0"
          />

          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Refine flight results"
            data-lenis-prevent
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 350 }}
            className="relative z-10 w-full max-h-[88vh] bg-white rounded-t-[28px] border-t border-[var(--ink)] flex flex-col tabular-nums overflow-hidden"
          >
            <div className="w-full flex items-center justify-center pt-3 pb-1">
              <div className="w-12 h-1.5 rounded-full bg-[var(--rule)]" />
            </div>

            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--rule)]">
              <div>
                <h3 className="text-xl font-bold tracking-[-0.01em] text-[var(--ink)]">
                  Refine results
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Filter by stops, airlines, cabins, and flight schedule
                </p>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close filters drawer"
                className="w-10 h-10 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
              <FlightFilterGroups
                flights={flights}
                filters={filters}
                onFilterChange={onFilterChange}
                priceBounds={priceBounds}
                variant="drawer"
              />
            </div>

            <div className="p-4 sm:p-5 border-t border-[var(--rule)] bg-white flex items-center justify-between gap-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={onReset}
                  className="text-sm font-bold text-[var(--ink)] underline underline-offset-4 hover:text-[var(--terracotta)] transition-colors cursor-pointer"
                >
                  Reset all
                </button>
              ) : (
                <span className="text-xs text-[var(--muted)]">No filters active</span>
              )}

              <button
                type="button"
                onClick={onClose}
                className="h-12 px-7 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold transition-colors cursor-pointer ml-auto"
              >
                Show {filteredCount} {filteredCount === 1 ? "Flight" : "Flights"}
              </button>
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
