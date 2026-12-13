"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { AnimatePresence } from "motion/react";
import { ArrowUpRightIcon, CalendarIcon, RestartIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { HotelDateRangePopover } from "@/components/hotels/hotel-search-popovers";

interface HotelDateRangeBarProps {
  hotelId: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
}

function formatStayDate(dateStr?: string): { primary: string; year: string } {
  if (!dateStr) return { primary: "Select date", year: "Choose day" };
  try {
    const parsed = parseISO(dateStr);
    if (Number.isNaN(parsed.getTime())) return { primary: "Select date", year: "Choose day" };
    return { primary: format(parsed, "EEE, d MMM"), year: format(parsed, "yyyy") };
  } catch {
    return { primary: "Select date", year: "Choose day" };
  }
}

export function HotelDateRangeBar({
  hotelId,
  initialCheckIn = "",
  initialCheckOut = "",
}: HotelDateRangeBarProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-search-portal='true']")) return;
      if (containerRef.current && !containerRef.current.contains(target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const inFmt = formatStayDate(checkIn);
  const outFmt = formatStayDate(checkOut);
  const nights =
    checkIn && checkOut
      ? Math.max(0, differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn)))
      : 0;

  function handleApply() {
    const params = new URLSearchParams();
    if (checkIn.trim()) params.set("checkIn", checkIn.trim());
    if (checkOut.trim()) params.set("checkOut", checkOut.trim());
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/hotels/${hotelId}?${qs}` : `/hotels/${hotelId}`);
    });
  }

  function handleClear() {
    setCheckIn("");
    setCheckOut("");
    startTransition(() => {
      router.push(`/hotels/${hotelId}`);
    });
  }

  return (
    <div
      ref={containerRef}
      className="relative bg-white border border-[var(--rule)] rounded-none rounded-br-[28px] p-5 sm:p-6 shadow-[0_8px_28px_rgba(32,33,33,0.04)]"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-4 relative">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="w-full text-left px-4 py-3 border border-[var(--rule)] hover:border-[var(--ink)] transition-colors cursor-pointer bg-white"
          >
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <span>Check-in</span>
              <CalendarIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
            </div>
            <div className="text-lg font-bold text-[var(--ink)] mt-1 tabular-nums">
              {inFmt.primary}
            </div>
            <div className="text-xs text-[var(--muted)] tabular-nums">{inFmt.year}</div>
          </button>

          <AnimatePresence>
            {open && (
              <HotelDateRangePopover
                checkIn={checkIn}
                checkOut={checkOut}
                onSelectCheckIn={setCheckIn}
                onSelectCheckOut={setCheckOut}
                onClose={() => setOpen(false)}
              />
            )}
          </AnimatePresence>
        </div>

        <div className="md:col-span-4">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="w-full text-left px-4 py-3 border border-[var(--rule)] hover:border-[var(--ink)] transition-colors cursor-pointer bg-white"
          >
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <span>Check-out</span>
              {nights > 0 && (
                <span className="font-semibold text-[var(--terracotta)] tabular-nums">
                  {nights} {nights === 1 ? "night" : "nights"}
                </span>
              )}
            </div>
            <div className="text-lg font-bold text-[var(--ink)] mt-1 tabular-nums">
              {outFmt.primary}
            </div>
            <div className="text-xs text-[var(--muted)] tabular-nums">{outFmt.year}</div>
          </button>
        </div>

        <div className="md:col-span-4 flex items-center gap-2.5">
          <button
            type="button"
            disabled={isPending}
            onClick={handleApply}
            className={`flex-1 h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold text-sm px-6 flex items-center justify-center gap-2 cursor-pointer group disabled:opacity-60 ${TACTILE_BUTTON}`}
          >
            {isPending && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{isPending ? "Checking…" : "Check Availability"}</span>
            {!isPending && (
              <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            )}
          </button>
          {(checkIn || checkOut) && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleClear}
              className={`h-12 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-sm font-medium text-[var(--ink)] cursor-pointer disabled:opacity-50 ${TACTILE_BUTTON}`}
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
