"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { m } from "motion/react";
import { CloseIcon } from "@/components/ui/icons";
import { CustomFlightCalendar } from "@/components/flights/custom-flight-calendar";
import { useViewportPopoverShift } from "@/lib/use-viewport-popover";

const emptySubscribe = () => () => {};

export interface DatePickerPopoverProps {
  departureDate: string;
  returnDate: string;
  tripType: "one-way" | "round-trip";
  onSelectDeparture: (date: string) => void;
  onSelectReturn: (date: string) => void;
  onClose: () => void;
}

export function DatePickerPopover({
  departureDate,
  returnDate,
  tripType,
  onSelectDeparture,
  onSelectReturn,
  onClose,
}: DatePickerPopoverProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const lenis = useLenis();
  const { ref: desktopPopoverRef, shiftX } = useViewportPopoverShift<HTMLDivElement>();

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
        aria-label="Close date selector"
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
        aria-label="Select travel dates"
        data-lenis-prevent
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 320 }}
        className="fixed inset-x-0 bottom-0 z-[101] bg-white text-[var(--ink)] border-t border-[var(--rule)] p-5 rounded-t-[28px] pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[92vh] overflow-y-auto"
      >
        {/* Native Pull Handle Indicator */}
        <div className="w-10 h-1 bg-[var(--rule)] rounded-full mx-auto mb-3.5" />

        {/* Drawer Header */}
        <div className="flex items-center justify-between pb-3.5 mb-3 border-b border-[var(--rule)]">
          <div>
            <span className="text-base font-bold text-[var(--ink)] tracking-tight">
              Select Dates
            </span>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              {tripType === "round-trip"
                ? "Choose departure and return dates"
                : "Choose departure date"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close date selector"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] transition-colors cursor-pointer"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Calendar Picker Component */}
        <CustomFlightCalendar
          departureDate={departureDate}
          returnDate={returnDate}
          tripType={tripType}
          onSelectDeparture={onSelectDeparture}
          onSelectReturn={onSelectReturn}
          onConfirm={onClose}
        />
      </m.div>
    </div>
  );

  return (
    <>
      {/* Mobile Rendering via React Portal */}
      {isMounted && createPortal(mobileContent, document.body)}

      {/* Desktop Popover (Anchored cleanly to trigger & clamped to viewport) */}
      <div
        ref={desktopPopoverRef}
        style={shiftX !== 0 ? { transform: `translateX(${shiftX}px)` } : undefined}
        className={`hidden sm:block absolute left-0 top-full mt-2.5 z-50 ${
          tripType === "round-trip"
            ? "w-[min(660px,calc(100vw-2rem))]"
            : "w-[min(380px,calc(100vw-2rem))]"
        }`}
      >
        <m.div
          role="dialog"
          aria-label="Select travel dates"
          data-lenis-prevent
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="origin-top-left bg-white border border-[var(--ink)] p-5 rounded-none rounded-br-[25px] max-h-[min(82vh,540px)] overflow-y-auto shadow-[0_20px_48px_-20px_rgba(9,15,19,0.2)]"
        >
          <CustomFlightCalendar
            departureDate={departureDate}
            returnDate={returnDate}
            tripType={tripType}
            onSelectDeparture={onSelectDeparture}
            onSelectReturn={onSelectReturn}
            onConfirm={onClose}
          />
        </m.div>
      </div>
    </>
  );
}
