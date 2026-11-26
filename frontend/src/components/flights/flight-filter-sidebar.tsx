"use client";

import { AnimatePresence, m } from "motion/react";
import { CloseIcon, FilterIcon, RestartIcon } from "@/components/ui/icons";
import { CabinClass, Flight } from "@/types/flights";
import { FilterState, FlightFilterGroups } from "@/components/flights/flight-filter-groups";
import { formatCurrency } from "@/lib/utils";

export type { FilterState };

interface FlightFilterSidebarProps {
  flights: Flight[];
  filters: FilterState;
  onFilterChange: (newFilters: FilterState) => void;
  onReset: () => void;
  priceBounds: { min: number; max: number };
}

const CABIN_SHORT_LABELS: Record<CabinClass, string> = {
  ECONOMY: "Economy",
  PREMIUM_ECONOMY: "Premium",
  BUSINESS: "Business",
  FIRST: "First",
};

const TIME_CHIP_CLASSES = {
  morning:
    "bg-[var(--status-hold-bg)] text-[var(--terracotta)] border-[var(--terracotta)]/35 hover:bg-[var(--terracotta)] hover:text-white",
  afternoon:
    "bg-[var(--cloud-blue)]/60 text-[var(--ink)] border-[var(--sea-blue)]/50 hover:bg-[var(--sea-blue)] hover:text-[var(--ink)]",
  evening:
    "bg-[var(--panel-gray)] text-[var(--midnight)] border-[var(--midnight)]/30 hover:bg-[var(--midnight)] hover:text-white",
} as const;

const DEFAULT_CHIP_CLASS =
  "bg-[#f9f1ee] text-[var(--terracotta)] border-[var(--terracotta)]/35 hover:bg-[var(--terracotta)] hover:text-white";

const TIME_SHORT_LABELS = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
} as const;

export function FlightFilterSidebar({
  flights,
  filters,
  onFilterChange,
  onReset,
  priceBounds,
}: FlightFilterSidebarProps) {
  const activeMaxPrice =
    filters.maxPrice !== null
      ? Math.min(Math.max(filters.maxPrice, priceBounds.min), priceBounds.max)
      : priceBounds.max;

  const activeChips: { key: string; label: string; chipClass?: string; onRemove: () => void }[] = [];

  if (filters.directOnly) {
    activeChips.push({
      key: "direct",
      label: "Direct only",
      onRemove: () => onFilterChange({ ...filters, directOnly: false }),
    });
  }
  for (const airline of filters.selectedAirlines) {
    activeChips.push({
      key: `airline-${airline}`,
      label: airline,
      onRemove: () =>
        onFilterChange({
          ...filters,
          selectedAirlines: filters.selectedAirlines.filter((a) => a !== airline),
        }),
    });
  }
  for (const cabin of filters.selectedCabins) {
    activeChips.push({
      key: `cabin-${cabin}`,
      label: CABIN_SHORT_LABELS[cabin],
      onRemove: () =>
        onFilterChange({
          ...filters,
          selectedCabins: filters.selectedCabins.filter((c) => c !== cabin),
        }),
    });
  }
  if (activeMaxPrice < priceBounds.max) {
    activeChips.push({
      key: "price",
      label: `Up to ${formatCurrency(activeMaxPrice)}`,
      onRemove: () => onFilterChange({ ...filters, maxPrice: null }),
    });
  }
  for (const slot of filters.timeOfDay) {
    activeChips.push({
      key: `time-${slot}`,
      label: TIME_SHORT_LABELS[slot],
      chipClass: TIME_CHIP_CLASSES[slot],
      onRemove: () =>
        onFilterChange({
          ...filters,
          timeOfDay: filters.timeOfDay.filter((t) => t !== slot),
        }),
    });
  }

  const hasActiveFilters = activeChips.length > 0;

  return (
    <div className="w-full bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] overflow-hidden tabular-nums">
      {/* Fixed-Height Console Header — never shifts controls below when filters toggle */}
      <div className="px-5 py-4 bg-[var(--panel-gray)]/45 border-b border-[var(--rule)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 bg-[var(--ink)] text-white rounded-none rounded-br-[8px] flex items-center justify-center flex-shrink-0">
            <FilterIcon className="w-3.5 h-3.5" />
          </span>
          <h3 className="text-[18px] font-bold tracking-[-0.015em] text-[var(--ink)] leading-none truncate">
            Refine results
          </h3>
        </div>

        <button
          type="button"
          onClick={onReset}
          disabled={!hasActiveFilters}
          className={
            hasActiveFilters
              ? "inline-flex items-center gap-1 text-xs font-bold text-[var(--terracotta)] hover:text-[var(--ink)] cursor-pointer transition-colors flex-shrink-0"
              : "inline-flex items-center gap-1 text-xs font-bold text-transparent pointer-events-none select-none flex-shrink-0"
          }
          aria-hidden={!hasActiveFilters}
          tabIndex={hasActiveFilters ? 0 : -1}
        >
          <RestartIcon className="w-3.5 h-3.5" />
          <span>Reset ({activeChips.length})</span>
        </button>
      </div>

      {/* Filter Control Sections — pixel-locked positions during interaction */}
      <div className="p-4 space-y-4">
        <FlightFilterGroups
          flights={flights}
          filters={filters}
          onFilterChange={onFilterChange}
          priceBounds={priceBounds}
          variant="sidebar"
        />
      </div>

      {/* Bottom Active Chips Tray — mounts below all controls so nothing above ever jumps */}
      <AnimatePresence initial={false}>
        {hasActiveFilters && (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-t border-[var(--rule)] bg-[var(--panel-gray)]/35"
          >
            <div className="px-4 py-3 flex flex-wrap gap-1.5">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer rounded-none rounded-br-[8px] ${chip.chipClass ?? DEFAULT_CHIP_CLASS}`}
                >
                  <span>{chip.label}</span>
                  <CloseIcon className="w-2.5 h-2.5" />
                </button>
              ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
