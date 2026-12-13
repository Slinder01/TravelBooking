"use client";

import { useId, useState, type ReactNode } from "react";
import { SlidingTabIndicator, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { cn } from "@/lib/utils";

export type BookingTabFilter = "ALL" | "UPCOMING" | "PAST" | "CANCELLED";

const BOOKING_TABS: Array<{ id: BookingTabFilter; label: string }> = [
  { id: "ALL", label: "All Bookings" },
  { id: "UPCOMING", label: "Upcoming" },
  { id: "PAST", label: "Past" },
  { id: "CANCELLED", label: "Cancelled" },
];

export function BookingHistory<T>({
  items,
  classify,
  children,
}: {
  items: T[];
  classify: (item: T) => Exclude<BookingTabFilter, "ALL">;
  children: (page: T[]) => ReactNode;
}) {
  const indicatorId = useId();
  const [selectedTab, setSelectedTab] = useState<BookingTabFilter>("ALL");
  const [page, setPage] = useState(1);
  const filtered =
    selectedTab === "ALL" ? items : items.filter((item) => classify(item) === selectedTab);
  const pages = Math.ceil(filtered.length / 10);
  const current = Math.min(page, Math.max(1, pages));

  return (
    <>
      <div
        role="group"
        aria-label="Filter bookings by category"
        className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--rule)] bg-white divide-x divide-[var(--rule)]"
      >
        {BOOKING_TABS.map((tab) => {
          const isSelected = selectedTab === tab.id;
          const count =
            tab.id === "ALL"
              ? items.length
              : items.filter((b) => classify(b) === tab.id).length;
          return (
            <button
              key={tab.id}
              aria-pressed={isSelected}
              type="button"
              onClick={() => {
                setSelectedTab(tab.id);
                setPage(1);
              }}
              className={cn(
                "relative py-3 px-2 text-center text-xs cursor-pointer",
                TACTILE_BUTTON,
                isSelected
                  ? "bg-[var(--panel-gray)] text-[var(--ink)] font-bold"
                  : "text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--panel-gray)]/50"
              )}
            >
              {isSelected && (
                <SlidingTabIndicator
                  layoutId={`booking-history-tab-${indicatorId}`}
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink)]"
                />
              )}
              <span>{tab.label}</span>
              <span className="text-[10px] ml-1.5 opacity-60 tabular-nums">({count})</span>
            </button>
          );
        })}
      </div>

      {children(filtered.slice((current - 1) * 10, current * 10))}
      {pages > 1 && (
        <nav
          aria-label="Booking pages"
          className="flex items-center justify-center gap-5 text-xs font-semibold tabular-nums"
        >
          <button
            type="button"
            className={cn(
              "h-9 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] bg-white px-4 text-[var(--ink)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
              TACTILE_BUTTON
            )}
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            Previous
          </button>
          <span aria-live="polite" className="text-[var(--muted)]">
            Page {current} of {pages}
          </span>
          <button
            type="button"
            className={cn(
              "h-9 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] bg-white px-4 text-[var(--ink)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
              TACTILE_BUTTON
            )}
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </>
  );
}
