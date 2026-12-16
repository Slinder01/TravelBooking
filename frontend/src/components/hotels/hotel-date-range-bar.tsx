"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { AnimatePresence, m } from "motion/react";
import { CalendarIcon, RestartIcon } from "@/components/ui/icons";
import {
  KINETIC_TAP_SPRING,
  KineticTakeoffArrow,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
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
      className="relative bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] p-4 sm:px-6 sm:py-5"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-0 md:divide-x md:divide-[var(--rule)] items-stretch">
        <div className="md:col-span-4 relative pb-3.5 md:pb-0 md:pr-6 border-b md:border-b-0 border-[var(--rule)]">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="w-full text-left flex flex-col justify-between py-1 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Check-in</span>
              <CalendarIcon className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors" />
            </div>
            <div
              className={`text-xl font-bold mt-1 mb-0.5 leading-tight tracking-[-0.015em] tabular-nums transition-opacity group-hover:opacity-75 ${
                checkIn ? "text-[var(--ink)]" : "text-[var(--muted)]/65"
              }`}
            >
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

        <div className="md:col-span-4 py-3.5 md:py-0 md:px-6 border-b md:border-b-0 border-[var(--rule)]">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="w-full text-left flex flex-col justify-between py-1 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Check-out</span>
              {nights > 0 ? (
                <span className="font-semibold text-[var(--terracotta)] tabular-nums">
                  {nights} {nights === 1 ? "night" : "nights"}
                </span>
              ) : (
                <CalendarIcon className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors" />
              )}
            </div>
            <div
              className={`text-xl font-bold mt-1 mb-0.5 leading-tight tracking-[-0.015em] tabular-nums transition-opacity group-hover:opacity-75 ${
                checkOut ? "text-[var(--ink)]" : "text-[var(--muted)]/65"
              }`}
            >
              {outFmt.primary}
            </div>
            <div className="text-xs text-[var(--muted)] tabular-nums">{outFmt.year}</div>
          </button>
        </div>

        <div className="md:col-span-4 pt-4 md:pt-0 md:pl-6 flex items-center gap-2.5">
          <m.button
            type="button"
            disabled={isPending}
            onClick={handleApply}
            whileTap={{ scale: 0.94 }}
            transition={KINETIC_TAP_SPRING}
            className="flex-1 h-12 rounded-full bg-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#303131] text-white font-bold text-sm px-6 flex items-center justify-center gap-2 cursor-pointer select-none group disabled:opacity-60 transition-colors"
          >
            {isPending && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{isPending ? "Checking…" : "Check Availability"}</span>
            {!isPending && <KineticTakeoffArrow className="w-4 h-4 text-white" />}
          </m.button>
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
