"use client";

import { m, AnimatePresence } from "motion/react";
import { ArrowsLeftRightIcon } from "@/components/ui/icons";
import { AirportSplitDropdown } from "@/components/flights/airport-split-dropdown";
import { DatePickerPopover } from "@/components/flights/date-picker-popover";
import { Airport } from "@/types/flights";
import { cn } from "@/lib/utils";

export type ActiveSearchPopover = "origin" | "destination" | "dates" | "travelers" | null;

function parseDisplayDate(dateStr: string): { formatted: string; year: string } {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { formatted: "Select date", year: "Upcoming" };
  }
  try {
    const [y, mth, d] = dateStr.split("-").map(Number);
    const date = new Date(y, mth - 1, d);
    return {
      formatted: `${date.toLocaleDateString("en-US", { weekday: "short" })}, ${date.getDate()} ${date.toLocaleDateString("en-US", { month: "short" })}`,
      year: String(y),
    };
  } catch {
    return { formatted: dateStr, year: "2026" };
  }
}

function calculateNights(depStr: string, retStr: string): number {
  if (!depStr || !retStr) return 7;
  try {
    const [y1, m1, d1] = depStr.split("-").map(Number);
    const [y2, m2, d2] = retStr.split("-").map(Number);
    const diff = new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime();
    return Math.max(1, Math.round(diff / (1000 * 60 * 60 * 24)));
  } catch {
    return 7;
  }
}

interface HubBayProps {
  label: string;
  dropdownTitle: string;
  airport: Airport | null;
  placeholderTitle: string;
  placeholderSubtitle: string;
  hasError?: boolean;
  isOpen: boolean;
  filteredAirports: Airport[];
  previewAirport: Airport | undefined;
  airportQuery: string;
  onOpen: () => void;
  onClose: () => void;
  onQueryChange: (val: string) => void;
  onHoverAirport: (iata: string) => void;
  onSelectAirport: (iata: string) => void;
  onSwap?: () => void;
  canSwap?: boolean;
  swapRotation?: number;
  containerClassName: string;
}

export function HubBay({
  label,
  dropdownTitle,
  airport,
  placeholderTitle,
  placeholderSubtitle,
  hasError = false,
  isOpen,
  filteredAirports,
  previewAirport,
  airportQuery,
  onOpen,
  onClose,
  onQueryChange,
  onHoverAirport,
  onSelectAirport,
  onSwap,
  canSwap = true,
  swapRotation = 0,
  containerClassName,
}: HubBayProps) {
  return (
    <div className={containerClassName}>
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="w-full text-left flex flex-col justify-between py-1 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
      >
        <span
          className={cn(
            "text-xs font-medium transition-colors",
            hasError ? "text-[var(--terracotta)]" : "text-[var(--muted)]"
          )}
        >
          {label}
        </span>
        {airport ? (
          <>
            <div className="flex items-baseline gap-2.5 mt-1 mb-0.5 min-w-0">
              <span className="font-sans font-bold text-[24px] sm:text-[28px] leading-tight tracking-[-0.02em] text-[var(--ink)] group-hover:opacity-75 transition-opacity truncate">
                {airport.city}
              </span>
              <span className="font-sans font-semibold text-xs text-[var(--muted)] flex-shrink-0">
                {airport.iataCode}
              </span>
            </div>
            <span className="text-[13px] text-[var(--muted)] truncate font-normal">
              {airport.name}
            </span>
          </>
        ) : (
          <>
            <div className="flex items-baseline gap-2.5 mt-1 mb-0.5 min-w-0">
              <span
                className={cn(
                  "font-sans font-bold text-[24px] sm:text-[28px] leading-tight tracking-[-0.02em] transition-colors truncate",
                  hasError
                    ? "text-[var(--terracotta)]"
                    : "text-[var(--muted)]/60 group-hover:text-[var(--ink)]"
                )}
              >
                {placeholderTitle}
              </span>
            </div>
            <span
              className={cn(
                "text-[13px] truncate font-normal transition-colors",
                hasError ? "text-[var(--terracotta)]/85" : "text-[var(--muted)]"
              )}
            >
              {placeholderSubtitle}
            </span>
          </>
        )}
      </button>

      {onSwap && (
        <div className="absolute -right-5 top-1/2 -translate-y-1/2 z-20 hidden md:block">
          <button
            type="button"
            onClick={onSwap}
            disabled={!canSwap}
            title="Swap departure and destination"
            aria-label="Swap departure and arrival hubs"
            className={cn(
              "w-10 h-10 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] flex items-center justify-center transition-[transform,color,background-color,border-color,opacity] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2",
              canSwap
                ? "hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] active:scale-90 cursor-pointer"
                : "opacity-40 cursor-not-allowed"
            )}
          >
            <m.div
              animate={{ rotate: swapRotation }}
              transition={{ duration: 0.35, ease: [0.34, 1.56, 0.64, 1] }}
            >
              <ArrowsLeftRightIcon className="w-4 h-4" />
            </m.div>
          </button>
        </div>
      )}

      <AnimatePresence>
        {isOpen && (
          <AirportSplitDropdown
            airports={filteredAirports}
            selectedIata={airport?.iataCode || ""}
            previewAirport={previewAirport}
            query={airportQuery}
            title={dropdownTitle}
            onQueryChange={onQueryChange}
            onHoverAirport={onHoverAirport}
            onSelectAirport={onSelectAirport}
            onClose={onClose}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

interface DateBaysProps {
  departureDate: string;
  returnDate: string;
  tripType: "one-way" | "round-trip";
  isDatesOpen: boolean;
  onToggleDates: () => void;
  onOpenReturnDates: () => void;
  onSelectDeparture: (date: string) => void;
  onSelectReturn: (date: string) => void;
  onCloseDates: () => void;
}

export function DateBays({
  departureDate,
  returnDate,
  tripType,
  isDatesOpen,
  onToggleDates,
  onOpenReturnDates,
  onSelectDeparture,
  onSelectReturn,
  onCloseDates,
}: DateBaysProps) {
  const depDateInfo = parseDisplayDate(departureDate);
  const retDateInfo = parseDisplayDate(returnDate);
  const nights = calculateNights(departureDate, returnDate);

  return (
    <div className="grid grid-cols-2 md:contents border-b md:border-b-0 border-[var(--rule)]">
      <div className="relative pr-3 md:px-4 py-2.5 md:py-2 border-r border-[var(--rule)] md:col-span-2">
        <button
          type="button"
          onClick={onToggleDates}
          className="w-full text-left flex flex-col justify-between py-1 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
        >
          <span className="text-xs font-medium text-[var(--muted)]">Departure</span>
          <div className="font-bold text-[17px] sm:text-[19px] text-[var(--ink)] mt-1 mb-0.5 leading-tight truncate group-hover:opacity-75 transition-opacity">
            {depDateInfo.formatted}
          </div>
          <span className="text-[12px] text-[var(--muted)] whitespace-nowrap">
            {depDateInfo.year}
          </span>
        </button>

        <AnimatePresence>
          {isDatesOpen && (
            <DatePickerPopover
              departureDate={departureDate}
              returnDate={returnDate}
              tripType={tripType}
              onSelectDeparture={onSelectDeparture}
              onSelectReturn={onSelectReturn}
              onClose={onCloseDates}
            />
          )}
        </AnimatePresence>
      </div>

      <div className="relative pl-3 md:px-4 py-2.5 md:py-2 md:border-r border-[var(--rule)] md:col-span-2">
        <button
          type="button"
          onClick={onOpenReturnDates}
          className={cn(
            "w-full text-left flex flex-col justify-between py-1 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2",
            tripType === "one-way" ? "opacity-50 hover:opacity-80" : ""
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">Return</span>
            {tripType === "round-trip" && (
              <span className="text-[11px] font-semibold text-[var(--terracotta)] whitespace-nowrap">
                {nights} nights
              </span>
            )}
          </div>
          <div className="font-bold text-[17px] sm:text-[19px] text-[var(--ink)] mt-1 mb-0.5 leading-tight truncate group-hover:opacity-75 transition-opacity">
            {tripType === "round-trip" ? retDateInfo.formatted : "One way"}
          </div>
          <span className="text-[12px] text-[var(--muted)] whitespace-nowrap">
            {tripType === "round-trip" ? retDateInfo.year : "Add return leg"}
          </span>
        </button>
      </div>
    </div>
  );
}
