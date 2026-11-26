"use client";

import { cn, formatCurrency } from "@/lib/utils";

export type FlightSortOption = "cheapest" | "fastest" | "earliest";

interface FlightSortTabsProps {
  currentSort: FlightSortOption;
  onSortChange: (option: FlightSortOption) => void;
  lowestPrice?: number;
  shortestDurationFormatted?: string;
  earliestTime?: string;
  className?: string;
}

export function FlightSortTabs({
  currentSort,
  onSortChange,
  lowestPrice,
  shortestDurationFormatted,
  earliestTime,
  className,
}: FlightSortTabsProps) {
  const options: { id: FlightSortOption; label: string; mobileLabel: string; meta?: string }[] = [
    {
      id: "cheapest",
      label: "Lowest fare",
      mobileLabel: "Lowest",
      meta: lowestPrice !== undefined && lowestPrice > 0 ? formatCurrency(lowestPrice) : undefined,
    },
    {
      id: "fastest",
      label: "Shortest flight",
      mobileLabel: "Fastest",
      meta: shortestDurationFormatted || undefined,
    },
    {
      id: "earliest",
      label: "Earliest departure",
      mobileLabel: "Earliest",
      meta: earliestTime || undefined,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Sort flight results"
      className={cn(
        "grid grid-cols-3 border-y border-[var(--rule)] bg-white divide-x divide-[var(--rule)] tabular-nums",
        className
      )}
    >
      {options.map((opt) => {
        const isSelected = currentSort === opt.id;
        return (
          <button
            key={opt.id}
            role="tab"
            aria-selected={isSelected}
            type="button"
            onClick={() => onSortChange(opt.id)}
            className={cn(
              "py-2.5 sm:py-3.5 px-2 sm:px-4 text-left transition-colors duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-1 rounded-none border-b-2",
              isSelected
                ? "border-b-[var(--ink)] bg-[var(--panel-gray)]/55 text-[var(--ink)]"
                : "border-b-transparent text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--panel-gray)]/30"
            )}
          >
            <span className={cn("text-xs sm:text-sm truncate", isSelected ? "font-bold" : "font-medium")}>
              <span className="hidden sm:inline">{opt.label}</span>
              <span className="sm:hidden">{opt.mobileLabel}</span>
            </span>
            {opt.meta && (
              <span
                className={cn(
                  "text-[11px] sm:text-xs truncate",
                  isSelected ? "text-[var(--ink)] font-bold" : "text-[var(--muted)]"
                )}
              >
                {opt.meta}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
