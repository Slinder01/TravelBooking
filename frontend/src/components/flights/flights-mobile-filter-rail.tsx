"use client";

import { FilterIcon } from "@/components/ui/icons";
import { FilterState } from "@/components/flights/flight-filter-groups";
import { cn } from "@/lib/utils";

interface FlightsMobileFilterRailProps {
  activeFilterCount: number;
  filters: FilterState;
  onOpenDrawer: () => void;
  onToggleDirect: () => void;
  onToggleTimeSlot: (slot: "morning" | "afternoon" | "evening") => void;
}

const QUICK_SLOTS: { id: "morning" | "afternoon" | "evening"; label: string }[] = [
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
];

export function FlightsMobileFilterRail({
  activeFilterCount,
  filters,
  onOpenDrawer,
  onToggleDirect,
  onToggleTimeSlot,
}: FlightsMobileFilterRailProps) {
  const timeOfDaySet = new Set(filters.timeOfDay);

  return (
    <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 select-none">
      <button
        type="button"
        onClick={onOpenDrawer}
        className={cn(
          "flex items-center gap-2 h-10 px-4 rounded-full text-xs font-bold border transition-colors cursor-pointer flex-shrink-0",
          activeFilterCount > 0
            ? "bg-[var(--ink)] text-white border-[var(--ink)]"
            : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
        )}
      >
        <FilterIcon className="w-3.5 h-3.5" />
        <span>Filters</span>
        {activeFilterCount > 0 && (
          <span className="w-5 h-5 rounded-full bg-[var(--terracotta)] text-white text-[10px] font-bold flex items-center justify-center">
            {activeFilterCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onToggleDirect}
        className={cn(
          "h-10 px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer flex-shrink-0",
          filters.directOnly
            ? "bg-[var(--ink)] text-white border-[var(--ink)]"
            : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
        )}
      >
        Direct only
      </button>

      {QUICK_SLOTS.map((slot) => {
        const isSelected = timeOfDaySet.has(slot.id);
        return (
          <button
            key={slot.id}
            type="button"
            onClick={() => onToggleTimeSlot(slot.id)}
            className={cn(
              "h-10 px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer flex-shrink-0",
              isSelected
                ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
            )}
          >
            {slot.label}
          </button>
        );
      })}
    </div>
  );
}
