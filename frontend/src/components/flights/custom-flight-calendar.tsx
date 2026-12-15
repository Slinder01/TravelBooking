"use client";

import { useState, useMemo } from "react";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isBefore,
  isAfter,
  parseISO,
  startOfDay,
  addDays,
  differenceInCalendarDays,
} from "date-fns";
import { CaretLeftIcon, CaretRightIcon, CheckIcon } from "@/components/ui/icons";
import { getDefaultFlightDates } from "@/lib/flight-search-persistence";
import { cn } from "@/lib/utils";

export interface CustomFlightCalendarProps {
  departureDate: string; // "YYYY-MM-DD"
  returnDate: string;    // "YYYY-MM-DD"
  tripType: "one-way" | "round-trip";
  onSelectDeparture: (dateStr: string) => void;
  onSelectReturn: (dateStr: string) => void;
  onConfirm: () => void;
  minDate?: string;      // defaults to local today (YYYY-MM-DD) unless allowPastDates is true
  allowPastDates?: boolean;
  minNights?: number;
  startLabel?: string;
  endLabel?: string;
  className?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function CustomFlightCalendar({
  departureDate,
  returnDate,
  tripType,
  onSelectDeparture,
  onSelectReturn,
  onConfirm,
  minDate,
  allowPastDates = false,
  minNights = 0,
  startLabel = "Departure",
  endLabel = "Return",
  className,
}: CustomFlightCalendarProps) {
  const todayDate = useMemo(() => startOfDay(new Date()), []);

  const depDate = useMemo(() => {
    try {
      const parsed = startOfDay(parseISO(departureDate));
      return Number.isNaN(parsed.getTime()) ? addDays(todayDate, 1) : parsed;
    } catch {
      return addDays(todayDate, 1);
    }
  }, [departureDate, todayDate]);

  const retDate = useMemo(() => {
    try {
      const parsed = startOfDay(parseISO(returnDate));
      const minReturn = addDays(depDate, minNights);
      return Number.isNaN(parsed.getTime()) || isBefore(parsed, minReturn)
        ? addDays(depDate, Math.max(7, minNights))
        : parsed;
    } catch {
      return addDays(depDate, Math.max(7, minNights));
    }
  }, [returnDate, depDate, minNights]);

  const minSelectableDate = useMemo(() => {
    const floor = allowPastDates ? new Date(1970, 0, 1) : todayDate;
    if (!minDate) return floor;
    try {
      const parsed = startOfDay(parseISO(minDate));
      if (Number.isNaN(parsed.getTime()) || (!allowPastDates && isBefore(parsed, todayDate))) {
        return floor;
      }
      return parsed;
    } catch {
      return floor;
    }
  }, [minDate, todayDate, allowPastDates]);

  const [currentMonth, setCurrentMonth] = useState<Date>(() =>
    startOfMonth(isBefore(depDate, minSelectableDate) ? minSelectableDate : depDate)
  );
  const [activeTab, setActiveTab] = useState<"departure" | "return">("departure");
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const nights = useMemo(() => {
    if (tripType === "one-way") return 0;
    const diff = differenceInCalendarDays(retDate, depDate);
    return Math.max(1, diff);
  }, [depDate, retDate, tripType]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [currentMonth]);

  const canGoPrev = useMemo(() => {
    const prevMonth = subMonths(currentMonth, 1);
    return !isBefore(endOfMonth(prevMonth), minSelectableDate);
  }, [currentMonth, minSelectableDate]);

  const handlePrevMonth = () => {
    if (canGoPrev) setCurrentMonth((m) => subMonths(m, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth((m) => addMonths(m, 1));
  };

  const handleDateClick = (day: Date) => {
    if (isBefore(day, minSelectableDate)) return;

    const formatted = format(day, "yyyy-MM-dd");

    if (tripType === "one-way") {
      onSelectDeparture(formatted);
      return;
    }

    if (activeTab === "departure") {
      onSelectDeparture(formatted);
      const minReturn = addDays(day, minNights);
      const parsedReturn = returnDate ? startOfDay(parseISO(returnDate)) : null;
      const hasValidReturn =
        Boolean(parsedReturn) &&
        !Number.isNaN(parsedReturn!.getTime()) &&
        !isBefore(parsedReturn!, minReturn);
      if (
        !hasValidReturn ||
        isBefore(retDate, day) ||
        (minNights > 0 ? isBefore(retDate, minReturn) : isSameDay(retDate, day))
      ) {
        const nextReturn = addDays(day, Math.max(7, minNights));
        onSelectReturn(format(nextReturn, "yyyy-MM-dd"));
      }
      setActiveTab("return");
    } else {
      const minReturn = addDays(depDate, minNights);
      if (isBefore(day, depDate)) {
        onSelectDeparture(formatted);
        const nextReturn = addDays(day, Math.max(7, minNights));
        onSelectReturn(format(nextReturn, "yyyy-MM-dd"));
      } else if (minNights > 0 && isBefore(day, minReturn)) {
        if (!departureDate) {
          onSelectDeparture(format(depDate, "yyyy-MM-dd"));
        }
        onSelectReturn(format(minReturn, "yyyy-MM-dd"));
      } else {
        if (!departureDate) {
          onSelectDeparture(format(depDate, "yyyy-MM-dd"));
        }
        onSelectReturn(formatted);
      }
    }
  };

  const isInRange = (day: Date) => {
    if (tripType === "one-way") return false;

    if (activeTab === "return" && hoverDate && isAfter(hoverDate, depDate)) {
      return (
        (isAfter(day, depDate) && isBefore(day, hoverDate)) ||
        isSameDay(day, hoverDate)
      );
    }

    return isAfter(day, depDate) && isBefore(day, retDate);
  };

  return (
    <div
      className={cn(
        "w-full bg-white text-[var(--ink)] font-sans select-none tabular-nums",
        className
      )}
    >
      {/* Departure vs Return Selector Strip */}
      <div className="grid grid-cols-2 border-b border-[var(--rule)] pb-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab("departure")}
          className={cn(
            "p-3 text-left border transition-colors cursor-pointer rounded-none",
            activeTab === "departure"
              ? "border-[var(--ink)] bg-[var(--panel-gray)]/60"
              : "border-[var(--rule)] bg-white hover:border-[var(--ink)]"
          )}
        >
          <span className="text-[11px] font-medium text-[var(--muted)] block">
            {startLabel}
          </span>
          <div className="text-sm font-bold text-[var(--ink)] mt-0.5 truncate">
            {format(depDate, "EEE, d MMM yyyy")}
          </div>
        </button>

        <button
          type="button"
          disabled={tripType === "one-way"}
          onClick={() => tripType === "round-trip" && setActiveTab("return")}
          className={cn(
            "p-3 text-left border transition-colors rounded-none",
            tripType === "one-way"
              ? "opacity-35 border-[var(--rule)] bg-[var(--panel-gray)] cursor-not-allowed"
              : activeTab === "return"
              ? "border-[var(--ink)] bg-[var(--panel-gray)]/60 cursor-pointer"
              : "border-[var(--rule)] bg-white hover:border-[var(--ink)] cursor-pointer"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--muted)]">
              {endLabel}
            </span>
            {tripType === "round-trip" && (
              <span className="text-[11px] font-semibold text-[var(--terracotta)]">
                {nights} nights
              </span>
            )}
          </div>
          <div className="text-sm font-bold text-[var(--ink)] mt-0.5 truncate">
            {tripType === "round-trip" ? format(retDate, "EEE, d MMM yyyy") : "One way"}
          </div>
        </button>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between pt-4 pb-3">
        <button
          type="button"
          onClick={handlePrevMonth}
          disabled={!canGoPrev}
          title="Previous Month"
          aria-label="Previous Month"
          className="w-9 h-9 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <CaretLeftIcon className="w-3.5 h-3.5" />
        </button>

        <div className="text-[15px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          {format(currentMonth, "MMMM yyyy")}
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          title="Next Month"
          aria-label="Next Month"
          className="w-9 h-9 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] transition-colors cursor-pointer"
        >
          <CaretRightIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Calendar Matrix */}
      <div className="pb-4">
        <div className="grid grid-cols-7 mb-1.5 text-center">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="text-[11px] font-semibold text-[var(--muted)] py-1"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1">
          {calendarDays.map((day) => {
            const isCurrentMonth = isSameMonth(day, currentMonth);
            const isPast = isBefore(day, minSelectableDate);
            const isDep = isSameDay(day, depDate);
            const isRet = tripType === "round-trip" && isSameDay(day, retDate);
            const isRange = isInRange(day);

            if (!isCurrentMonth) {
              return (
                <div
                  key={day.toISOString()}
                  className="h-9 flex items-center justify-center text-xs text-[var(--muted)]/30 pointer-events-none select-none"
                >
                  {format(day, "d")}
                </div>
              );
            }

            return (
              <div
                key={day.toISOString()}
                className={cn(
                  "relative h-9 flex items-center justify-center",
                  isRange && "bg-[var(--panel-gray)]",
                  isDep && tripType === "round-trip" && !isSameDay(depDate, retDate) && "rounded-l-full bg-gradient-to-r from-transparent to-[var(--panel-gray)]",
                  isRet && !isSameDay(depDate, retDate) && "rounded-r-full bg-gradient-to-l from-transparent to-[var(--panel-gray)]"
                )}
                onMouseEnter={() => activeTab === "return" && setHoverDate(day)}
                onMouseLeave={() => setHoverDate(null)}
              >
                <button
                  type="button"
                  onClick={() => handleDateClick(day)}
                  disabled={isPast}
                  className={cn(
                    "w-8 h-8 rounded-full text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer relative z-10",
                    isPast && "text-[var(--muted)]/35 cursor-not-allowed hover:bg-transparent",
                    (isDep || isRet) && "bg-[var(--ink)] text-white font-bold",
                    isRange && !isDep && !isRet && "text-[var(--ink)] hover:bg-[var(--rule)]/50",
                    !isPast && !isDep && !isRet && !isRange && "text-[var(--ink)] hover:bg-[var(--panel-gray)]"
                  )}
                >
                  {format(day, "d")}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Confirmation Row */}
      <div className="pt-4 border-t border-[var(--rule)] flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            const defaults = getDefaultFlightDates(1, 7);
            onSelectDeparture(defaults.departureDate);
            onSelectReturn(defaults.returnDate);
            setCurrentMonth(startOfMonth(parseISO(defaults.departureDate)));
            setActiveTab("departure");
          }}
          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer py-1"
        >
          Reset dates
        </button>

        <button
          type="button"
          onClick={() => {
            if (tripType === "round-trip" && minNights > 0) {
              const parsedDep = departureDate ? startOfDay(parseISO(departureDate)) : null;
              const parsedRet = returnDate ? startOfDay(parseISO(returnDate)) : null;
              const hasValidPair =
                Boolean(parsedDep) &&
                Boolean(parsedRet) &&
                !Number.isNaN(parsedDep!.getTime()) &&
                !Number.isNaN(parsedRet!.getTime()) &&
                differenceInCalendarDays(parsedRet!, parsedDep!) >= minNights;
              if (!hasValidPair) {
                onSelectDeparture(format(depDate, "yyyy-MM-dd"));
                onSelectReturn(format(retDate, "yyyy-MM-dd"));
              }
            }
            onConfirm();
          }}
          className="h-10 px-5 bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold rounded-full transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <CheckIcon className="w-3.5 h-3.5" />
          <span>Confirm {tripType === "round-trip" ? `(${nights} nights)` : "Dates"}</span>
        </button>
      </div>
    </div>
  );
}
