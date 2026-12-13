"use client";

import { useId } from "react";
import { SlidingTabIndicator, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { cn } from "@/lib/utils";

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  itemLabel?: string;
  onPageChange: (page: number) => void;
  className?: string;
}

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function PaginationControls({
  currentPage,
  totalPages,
  totalItems,
  pageSize = 10,
  itemLabel = "items",
  onPageChange,
  className,
}: PaginationControlsProps) {
  const pillId = useId();
  if (totalPages <= 1 || totalItems === 0) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);
  const pageNumbers = buildPageNumbers(safePage, totalPages);

  return (
    <nav
      aria-label={`Pagination for ${itemLabel}`}
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[var(--rule)] tabular-nums",
        className
      )}
    >
      <p className="text-xs text-[var(--muted)]">
        Showing{" "}
        <span className="font-semibold text-[var(--ink)]">
          {startItem}–{endItem}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-[var(--ink)]">
          {totalItems.toLocaleString()}
        </span>{" "}
        {itemLabel} · Page {safePage} of {totalPages}
      </p>

      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className={cn(
            "h-8 px-3.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] bg-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer",
            TACTILE_BUTTON
          )}
        >
          Previous
        </button>

        {pageNumbers.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              aria-hidden="true"
              className="px-1.5 text-xs text-[var(--muted)] select-none"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              aria-current={entry === safePage ? "page" : undefined}
              onClick={() => onPageChange(entry)}
              className={cn(
                "relative min-w-8 h-8 px-2.5 rounded-full text-xs font-semibold cursor-pointer",
                TACTILE_BUTTON,
                entry === safePage
                  ? "text-white"
                  : "border border-[var(--rule)] text-[var(--ink)] bg-white hover:border-[var(--ink)]"
              )}
            >
              {entry === safePage && (
                <SlidingTabIndicator
                  layoutId={`pagination-pill-${pillId}`}
                  className="absolute inset-0 rounded-full bg-[var(--ink)]"
                />
              )}
              <span className="relative z-10">{entry}</span>
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className={cn(
            "h-8 px-3.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] bg-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer",
            TACTILE_BUTTON
          )}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
