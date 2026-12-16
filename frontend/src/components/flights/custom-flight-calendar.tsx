"use client";

import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { CaretLeftIcon, CaretRightIcon, CheckIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export interface CustomFlightCalendarProps {
  departureDate: string; // "YYYY-MM-DD" or ""
  returnDate: string; // "YYYY-MM-DD" or ""
  tripType: "one-way" | "round-trip";
  onSelectDeparture: (dateStr: string) => void;
  onSelectReturn: (dateStr: string) => void;
  onConfirm: () => void;
  minDate?: string; // defaults to local today (YYYY-MM-DD) unless allowPastDates is true
  allowPastDates?: boolean;
  minNights?: number;
  startLabel?: string;
  endLabel?: string;
  className?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parseSafeDate(raw?: string): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  try {
    const parsed = startOfDay(parseISO(raw));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

function buildMonthGrid(monthDate: Date): Date[] {
  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthStart);
  return eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 0 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
  });
}

function formatNightCount(count: number): string {
  return `${count} ${count === 1 ? "night" : "nights"}`;
}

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
  const isRangeMode = tripType === "round-trip";

  const minSelectableDate = useMemo(() => {
    const floor = allowPastDates ? new Date(1970, 0, 1) : todayDate;
    if (!minDate) return floor;
    const parsed = parseSafeDate(minDate);
    if (!parsed || (!allowPastDates && isBefore(parsed, todayDate))) {
      return floor;
    }
    return parsed;
  }, [minDate, todayDate, allowPastDates]);

  const depDate = useMemo(() => parseSafeDate(departureDate), [departureDate]);
  const retDate = useMemo(() => {
    if (!isRangeMode) return null;
    const parsed = parseSafeDate(returnDate);
    if (!parsed) return null;
    if (depDate) {
      const minRet = addDays(depDate, minNights);
      if (isBefore(parsed, minRet)) return null;
    }
    return parsed;
  }, [isRangeMode, returnDate, depDate, minNights]);

  const [currentMonth, setCurrentMonth] = useState<Date>(() =>
    startOfMonth(
      depDate && !isBefore(depDate, minSelectableDate) ? depDate : minSelectableDate
    )
  );
  const [activeTab, setActiveTab] = useState<"departure" | "return">(() =>
    isRangeMode && depDate && !retDate ? "return" : "departure"
  );
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const nextMonth = useMemo(() => addMonths(currentMonth, 1), [currentMonth]);
  const primaryDays = useMemo(() => buildMonthGrid(currentMonth), [currentMonth]);
  const secondaryDays = useMemo(() => buildMonthGrid(nextMonth), [nextMonth]);

  const isPreviewingEnd = Boolean(
    isRangeMode &&
      activeTab === "return" &&
      depDate &&
      !retDate &&
      hoverDate &&
      !isBefore(hoverDate, addDays(depDate, minNights))
  );

  const previewEndDate = isPreviewingEnd ? hoverDate : null;
  const effectiveEndDate = retDate ?? previewEndDate;

  const nights = useMemo(() => {
    if (!isRangeMode || !depDate || !effectiveEndDate) return 0;
    return Math.max(0, differenceInCalendarDays(effectiveEndDate, depDate));
  }, [isRangeMode, depDate, effectiveEndDate]);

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

    if (!isRangeMode) {
      onSelectDeparture(formatted);
      return;
    }

    // Starting a new range: 1st click sets start date only and awaits end date.
    if (activeTab === "departure" || !depDate) {
      onSelectDeparture(formatted);
      onSelectReturn("");
      setHoverDate(null);
      setActiveTab("return");
      return;
    }

    // Picking the end date: clicking before the minimum end date shifts start date cleanly.
    const minReturn = addDays(depDate, minNights);
    if (isBefore(day, minReturn)) {
      onSelectDeparture(formatted);
      onSelectReturn("");
      setHoverDate(null);
      setActiveTab("return");
      return;
    }

    onSelectReturn(formatted);
    setHoverDate(null);
    setActiveTab("departure");
  };

  const handleClear = () => {
    onSelectDeparture("");
    if (isRangeMode) onSelectReturn("");
    setHoverDate(null);
    setActiveTab("departure");
  };

  const renderMonth = (monthDate: Date, days: Date[], showNavLeft: boolean, showNavRight: boolean) => (
    <div className="min-w-0">
      <div className="flex items-center justify-between pb-3">
        {showNavLeft ? (
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={!canGoPrev}
            title="Previous Month"
            aria-label="Previous Month"
            className="w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <CaretLeftIcon className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="w-8 h-8" aria-hidden="true" />
        )}

        <div className="text-[14px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          {format(monthDate, "MMMM yyyy")}
        </div>

        {showNavRight ? (
          <button
            type="button"
            onClick={handleNextMonth}
            title="Next Month"
            aria-label="Next Month"
            className="w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] transition-colors cursor-pointer"
          >
            <CaretRightIcon className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="w-8 h-8" aria-hidden="true" />
        )}
      </div>

      <div className="grid grid-cols-7 mb-1 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-[11px] font-semibold text-[var(--muted)] py-1"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5">
        {days.map((day) => {
          const isCurrentMonth = isSameMonth(day, monthDate);
          if (!isCurrentMonth) {
            return <div key={day.toISOString()} aria-hidden="true" className="h-8" />;
          }

          const isPast = isBefore(day, minSelectableDate);
          const isToday = isSameDay(day, todayDate);
          const isDep = Boolean(depDate && isSameDay(day, depDate));
          const isRet = Boolean(isRangeMode && retDate && isSameDay(day, retDate));
          const isPreviewEnd = Boolean(previewEndDate && isSameDay(day, previewEndDate));

          const hasRangeSpan = Boolean(
            isRangeMode && depDate && effectiveEndDate && isAfter(effectiveEndDate, depDate)
          );
          const isInSelectedRange = Boolean(
            hasRangeSpan &&
              depDate &&
              effectiveEndDate &&
              isAfter(day, depDate) &&
              isBefore(day, effectiveEndDate)
          );
          const isRangeStartCap = hasRangeSpan && isDep;
          const isRangeEndCap = hasRangeSpan && (isRet || isPreviewEnd);

          const isMinBlockedEnd = Boolean(
            isRangeMode &&
              activeTab === "return" &&
              depDate &&
              !retDate &&
              minNights > 0 &&
              isSameDay(day, depDate)
          );

          return (
            <div
              key={day.toISOString()}
              className={cn(
                "relative h-8 flex items-center justify-center",
                isInSelectedRange && "bg-[var(--panel-gray)]",
                isRangeStartCap &&
                  "before:content-[''] before:absolute before:inset-y-0 before:right-0 before:w-1/2 before:bg-[var(--panel-gray)]",
                isRangeEndCap &&
                  "before:content-[''] before:absolute before:inset-y-0 before:left-0 before:w-1/2 before:bg-[var(--panel-gray)]"
              )}
              onMouseEnter={() => {
                if (isRangeMode && activeTab === "return" && depDate && !retDate && !isPast) {
                  setHoverDate(day);
                }
              }}
              onMouseLeave={() => {
                if (hoverDate && isSameDay(hoverDate, day)) {
                  setHoverDate(null);
                }
              }}
            >
              <button
                type="button"
                onClick={() => handleDateClick(day)}
                disabled={isPast}
                aria-label={`${format(day, "EEEE, d MMMM yyyy")}${isToday ? " (Today)" : ""}`}
                aria-pressed={isDep || isRet}
                className={cn(
                  "relative z-10 w-8 h-8 rounded-full text-xs font-semibold flex flex-col items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-1",
                  isPast && "text-[var(--muted)]/35 cursor-not-allowed hover:bg-transparent",
                  (isDep || isRet) && "bg-[var(--ink)] text-white font-bold",
                  isPreviewEnd &&
                    !isDep &&
                    !isRet &&
                    "border border-[var(--ink)] bg-white text-[var(--ink)] font-bold",
                  isInSelectedRange &&
                    !isDep &&
                    !isRet &&
                    !isPreviewEnd &&
                    "text-[var(--ink)] hover:bg-[var(--rule)]/60",
                  !isPast &&
                    !isDep &&
                    !isRet &&
                    !isPreviewEnd &&
                    !isInSelectedRange &&
                    "text-[var(--ink)] hover:bg-[var(--panel-gray)]",
                  isMinBlockedEnd && "ring-2 ring-[var(--ink)]/20"
                )}
              >
                <span className="leading-none">{format(day, "d")}</span>
                {isToday && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "w-1 h-1 rounded-full mt-0.5",
                      isDep || isRet ? "bg-[var(--terracotta)]" : "bg-[var(--terracotta)]"
                    )}
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  const hasAnyDate = Boolean(depDate || retDate);
  const needsEndDate = Boolean(isRangeMode && depDate && !retDate);
  const canConfirm = isRangeMode ? !needsEndDate : Boolean(depDate);

  const confirmLabel = !isRangeMode
    ? depDate
      ? `Apply · ${format(depDate, "d MMM")}`
      : `Select ${startLabel.toLowerCase()}`
    : depDate && retDate
      ? `Apply (${formatNightCount(nights)})`
      : depDate
        ? `Select ${endLabel.toLowerCase()}`
        : "Done";

  return (
    <div
      className={cn(
        "w-full bg-white text-[var(--ink)] font-sans select-none tabular-nums",
        className
      )}
    >
      {/* Active Step Header */}
      <div
        className={cn(
          "grid border-b border-[var(--rule)] pb-3.5 gap-2.5",
          isRangeMode ? "grid-cols-2" : "grid-cols-1"
        )}
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab("departure");
            setHoverDate(null);
          }}
          className={cn(
            "relative px-3.5 py-2.5 text-left border transition-colors cursor-pointer rounded-none",
            activeTab === "departure"
              ? "border-[var(--ink)] bg-[var(--panel-gray)]/55"
              : "border-[var(--rule)] bg-white hover:border-[var(--ink)]"
          )}
        >
          <span className="text-[11px] font-medium text-[var(--muted)] block">
            {startLabel}
          </span>
          <div
            className={cn(
              "text-sm font-bold mt-0.5 truncate",
              depDate ? "text-[var(--ink)]" : "text-[var(--muted)]/65"
            )}
          >
            {depDate ? format(depDate, "EEE, d MMM yyyy") : "Select date"}
          </div>
          {activeTab === "departure" && (
            <span
              aria-hidden="true"
              className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--ink)]"
            />
          )}
        </button>

        {isRangeMode && (
          <button
            type="button"
            onClick={() => {
              if (!depDate) {
                setActiveTab("departure");
              } else {
                setActiveTab("return");
              }
            }}
            className={cn(
              "relative px-3.5 py-2.5 text-left border transition-colors cursor-pointer rounded-none",
              activeTab === "return"
                ? "border-[var(--ink)] bg-[var(--panel-gray)]/55"
                : "border-[var(--rule)] bg-white hover:border-[var(--ink)]"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--muted)]">
                {endLabel}
              </span>
              {nights > 0 && (
                <span className="text-[11px] font-semibold text-[var(--terracotta)]">
                  {formatNightCount(nights)}
                </span>
              )}
            </div>
            <div
              className={cn(
                "text-sm font-bold mt-0.5 truncate",
                retDate
                  ? "text-[var(--ink)]"
                  : previewEndDate
                    ? "text-[var(--ink)]/70"
                    : "text-[var(--muted)]/65"
              )}
            >
              {retDate
                ? format(retDate, "EEE, d MMM yyyy")
                : previewEndDate
                  ? format(previewEndDate, "EEE, d MMM yyyy")
                  : depDate
                    ? `Select ${endLabel.toLowerCase()}`
                    : "Select date"}
            </div>
            {activeTab === "return" && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--ink)]"
              />
            )}
          </button>
        )}
      </div>

      {/* Month Grids: 2 side-by-side months on sm:+ for range mode, 1 month on mobile or one-way */}
      <div className="py-3">
        {isRangeMode ? (
          <>
            <div className="sm:hidden">
              {renderMonth(currentMonth, primaryDays, true, true)}
            </div>
            <div className="hidden sm:grid sm:grid-cols-2 sm:gap-6">
              {renderMonth(currentMonth, primaryDays, true, false)}
              {renderMonth(nextMonth, secondaryDays, false, true)}
            </div>
          </>
        ) : (
          renderMonth(currentMonth, primaryDays, true, true)
        )}
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[var(--rule)] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasAnyDate}
          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer py-1"
        >
          Clear dates
        </button>

        <button
          type="button"
          disabled={!canConfirm}
          onClick={onConfirm}
          className="h-10 px-5 bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          {canConfirm && <CheckIcon className="w-3.5 h-3.5" />}
          <span>{confirmLabel}</span>
        </button>
      </div>
    </div>
  );
}
