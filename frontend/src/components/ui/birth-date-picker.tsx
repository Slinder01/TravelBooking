"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isSameDay,
  isSameMonth,
  parseISO,
  setMonth,
  setYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { AnimatePresence, m } from "motion/react";
import { useLenis } from "lenis/react";
import {
  CalendarIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CloseIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const MIN_YEAR = 1910;
const DEFAULT_OPEN_YEAR = 1995;

type PickerView = "days" | "months" | "years";

interface BirthDatePickerProps {
  id?: string;
  value: string; // "YYYY-MM-DD" or ""
  maxDate?: string; // "YYYY-MM-DD"
  disabled?: boolean;
  hasError?: boolean;
  placeholder?: string;
  onChange: (isoDate: string) => void;
}

function parseSafeIso(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  try {
    const parsed = startOfDay(parseISO(value));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

function BirthDateCalendarCore({
  selectedDate,
  maxDateObj,
  onSelectDate,
  onClear,
  onClose,
}: {
  selectedDate: Date | null;
  maxDateObj: Date;
  onSelectDate: (iso: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const maxYear = maxDateObj.getFullYear();
  const initialDate = selectedDate ?? new Date(Math.min(DEFAULT_OPEN_YEAR, maxYear), 0, 1);

  const [cursorMonth, setCursorMonth] = useState<Date>(() => startOfMonth(initialDate));
  const [view, setView] = useState<PickerView>("days");
  const [yearWindowStart, setYearWindowStart] = useState<number>(
    () => Math.floor(initialDate.getFullYear() / 12) * 12
  );

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(cursorMonth);
    const monthEnd = endOfMonth(monthStart);
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 0 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
    });
  }, [cursorMonth]);

  const yearsGrid = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearWindowStart + idx),
    [yearWindowStart]
  );

  const canGoNextMonth = useMemo(() => {
    const nextStart = startOfMonth(addMonths(cursorMonth, 1));
    return !isAfter(nextStart, startOfMonth(maxDateObj));
  }, [cursorMonth, maxDateObj]);

  const canGoPrevMonth = cursorMonth.getFullYear() > MIN_YEAR || cursorMonth.getMonth() > 0;
  const canGoNextYearPage = yearWindowStart + 12 <= maxYear;
  const canGoPrevYearPage = yearWindowStart - 12 >= MIN_YEAR - 11;

  const handleHeaderToggle = () => {
    if (view === "days") {
      setYearWindowStart(Math.floor(cursorMonth.getFullYear() / 12) * 12);
      setView("years");
    } else if (view === "years") {
      setView("months");
    } else {
      setView("days");
    }
  };

  const handlePrevNav = () => {
    if (view === "years") {
      if (canGoPrevYearPage) setYearWindowStart((y) => Math.max(MIN_YEAR, y - 12));
    } else if (view === "months") {
      if (cursorMonth.getFullYear() > MIN_YEAR) {
        setCursorMonth((m) => setYear(m, m.getFullYear() - 1));
      }
    } else if (canGoPrevMonth) {
      setCursorMonth((m) => subMonths(m, 1));
    }
  };

  const handleNextNav = () => {
    if (view === "years") {
      if (canGoNextYearPage) setYearWindowStart((y) => y + 12);
    } else if (view === "months") {
      if (cursorMonth.getFullYear() < maxYear) {
        setCursorMonth((m) => setYear(m, m.getFullYear() + 1));
      }
    } else if (canGoNextMonth) {
      setCursorMonth((m) => addMonths(m, 1));
    }
  };

  const prevDisabled =
    view === "years"
      ? !canGoPrevYearPage
      : view === "months"
      ? cursorMonth.getFullYear() <= MIN_YEAR
      : !canGoPrevMonth;

  const nextDisabled =
    view === "years"
      ? !canGoNextYearPage
      : view === "months"
      ? cursorMonth.getFullYear() >= maxYear
      : !canGoNextMonth;

  const headerLabel =
    view === "years"
      ? `${Math.max(MIN_YEAR, yearWindowStart)} – ${Math.min(maxYear, yearWindowStart + 11)}`
      : view === "months"
      ? String(cursorMonth.getFullYear())
      : format(cursorMonth, "MMMM yyyy");

  return (
    <div className="w-full bg-white text-[var(--ink)] font-sans select-none tabular-nums">
      {/* Navigation Header with Quick Year/Month Switcher */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[var(--rule)]">
        <button
          type="button"
          onClick={handlePrevNav}
          disabled={prevDisabled}
          aria-label={view === "years" ? "Previous years" : view === "months" ? "Previous year" : "Previous month"}
          className="w-9 h-9 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <CaretLeftIcon className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleHeaderToggle}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold text-[var(--ink)] hover:bg-[var(--panel-gray)] transition-colors cursor-pointer"
        >
          <span>{headerLabel}</span>
          <CaretDownIcon
            className={cn(
              "w-3.5 h-3.5 text-[var(--muted)] transition-transform duration-200",
              view !== "days" && "rotate-180 text-[var(--ink)]"
            )}
          />
        </button>

        <button
          type="button"
          onClick={handleNextNav}
          disabled={nextDisabled}
          aria-label={view === "years" ? "Next years" : view === "months" ? "Next year" : "Next month"}
          className="w-9 h-9 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <CaretRightIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Animated View Switcher: Days / Months / Years */}
      <div className="pt-3.5 pb-4 min-h-[252px]">
        <AnimatePresence mode="wait" initial={false}>
          {view === "years" && (
            <m.div
              key={`years-${yearWindowStart}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-3 gap-2"
            >
              {yearsGrid.map((year) => {
                const isDisabled = year < MIN_YEAR || year > maxYear;
                const isSelected = selectedDate?.getFullYear() === year;
                const isCursor = cursorMonth.getFullYear() === year;
                return (
                  <button
                    key={year}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      const clampedMonth =
                        year === maxYear && cursorMonth.getMonth() > maxDateObj.getMonth()
                          ? maxDateObj.getMonth()
                          : cursorMonth.getMonth();
                      setCursorMonth(startOfMonth(new Date(year, clampedMonth, 1)));
                      setView("months");
                    }}
                    className={cn(
                      "h-11 text-xs font-bold border transition-colors cursor-pointer",
                      isDisabled && "opacity-25 cursor-not-allowed border-transparent text-[var(--muted)]",
                      !isDisabled && isSelected && "bg-[var(--ink)] text-white border-[var(--ink)] rounded-none rounded-br-[12px]",
                      !isDisabled && !isSelected && isCursor && "border-[var(--ink)] bg-[var(--panel-gray)]/70 text-[var(--ink)] rounded-none",
                      !isDisabled && !isSelected && !isCursor && "border-[var(--rule)] bg-white text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 rounded-none"
                    )}
                  >
                    {year}
                  </button>
                );
              })}
            </m.div>
          )}

          {view === "months" && (
            <m.div
              key={`months-${cursorMonth.getFullYear()}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-3 gap-2"
            >
              {MONTHS_SHORT.map((monthLabel, idx) => {
                const candidate = new Date(cursorMonth.getFullYear(), idx, 1);
                const isDisabled = isAfter(startOfMonth(candidate), startOfMonth(maxDateObj));
                const isSelected =
                  selectedDate !== null &&
                  selectedDate.getFullYear() === cursorMonth.getFullYear() &&
                  selectedDate.getMonth() === idx;
                return (
                  <button
                    key={monthLabel}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      setCursorMonth(startOfMonth(setMonth(cursorMonth, idx)));
                      setView("days");
                    }}
                    className={cn(
                      "h-11 text-xs font-bold border transition-colors cursor-pointer",
                      isDisabled && "opacity-25 cursor-not-allowed border-transparent text-[var(--muted)]",
                      !isDisabled && isSelected && "bg-[var(--ink)] text-white border-[var(--ink)] rounded-none rounded-br-[12px]",
                      !isDisabled && !isSelected && "border-[var(--rule)] bg-white text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 rounded-none"
                    )}
                  >
                    {monthLabel}
                  </button>
                );
              })}
            </m.div>
          )}

          {view === "days" && (
            <m.div
              key={`days-${format(cursorMonth, "yyyy-MM")}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="grid grid-cols-7 mb-1.5 text-center">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="text-[11px] font-semibold text-[var(--muted)] py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1">
                {calendarDays.map((day) => {
                  const inMonth = isSameMonth(day, cursorMonth);
                  const isFuture = isAfter(day, maxDateObj);
                  const isSelected = selectedDate !== null && isSameDay(day, selectedDate);

                  if (!inMonth) {
                    return (
                      <div
                        key={day.toISOString()}
                        className="h-9 flex items-center justify-center text-xs text-[var(--muted)]/25 pointer-events-none"
                      >
                        {format(day, "d")}
                      </div>
                    );
                  }

                  return (
                    <div key={day.toISOString()} className="h-9 flex items-center justify-center">
                      <button
                        type="button"
                        disabled={isFuture}
                        onClick={() => {
                          onSelectDate(format(day, "yyyy-MM-dd"));
                          onClose();
                        }}
                        className={cn(
                          "w-8 h-8 rounded-full text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer",
                          isFuture && "text-[var(--muted)]/30 cursor-not-allowed hover:bg-transparent",
                          isSelected && "bg-[var(--ink)] text-white font-bold",
                          !isFuture && !isSelected && "text-[var(--ink)] hover:bg-[var(--panel-gray)]"
                        )}
                      >
                        {format(day, "d")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[var(--rule)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onClear();
            onClose();
          }}
          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer py-1"
        >
          Clear
        </button>

        <button
          type="button"
          onClick={() => {
            setYearWindowStart(Math.floor(cursorMonth.getFullYear() / 12) * 12);
            setView((prev) => (prev === "years" ? "days" : "years"));
          }}
          className="text-xs font-semibold text-[var(--terracotta)] hover:text-[var(--ink)] transition-colors cursor-pointer py-1"
        >
          {view === "years" ? "Back to calendar" : "Jump to year"}
        </button>
      </div>
    </div>
  );
}

export function BirthDatePicker({
  id,
  value,
  maxDate,
  disabled = false,
  hasError = false,
  placeholder = "Select date of birth",
  onChange,
}: BirthDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    openUpward: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const selectedDate = useMemo(() => parseSafeIso(value), [value]);
  const maxDateObj = useMemo(
    () => parseSafeIso(maxDate) ?? startOfDay(new Date()),
    [maxDate]
  );

  const updatePopoverPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popoverWidth = 344;
    const estimatedHeight = 390;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    const clampedLeft = Math.max(
      16,
      Math.min(rect.left, window.innerWidth - popoverWidth - 16)
    );
    setPopoverCoords(
      openUpward
        ? {
            bottom: window.innerHeight - rect.top + 10,
            left: clampedLeft,
            openUpward: true,
          }
        : {
            top: rect.bottom + 10,
            left: clampedLeft,
            openUpward: false,
          }
    );
  };

  useEffect(() => {
    if (!isOpen) return;

    const isMobile = window.innerWidth < 640;
    if (isMobile) {
      lenis?.stop();
      document.body.style.overflow = "hidden";
    } else {
      updatePopoverPosition();
    }

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    const handleReposition = () => {
      if (window.innerWidth >= 640) updatePopoverPosition();
    };

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      if (isMobile) {
        document.body.style.overflow = "";
        lenis?.start();
      }
    };
  }, [isOpen, lenis]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      updatePopoverPosition();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className={cn(
          "w-full h-12 px-4 text-sm border rounded-none flex items-center justify-between gap-3 text-left transition-colors duration-150 outline-none focus-visible:border-[var(--ink)] focus-visible:bg-white tabular-nums",
          disabled
            ? "opacity-50 cursor-not-allowed bg-[var(--panel-gray)] border-[var(--rule)]"
            : "cursor-pointer",
          !disabled && isOpen
            ? "bg-white border-[var(--ink)]"
            : !disabled && hasError
            ? "bg-[var(--status-alert-bg)]/40 border-[var(--status-alert)]"
            : !disabled && "bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 border-[var(--rule)]"
        )}
      >
        <span
          className={cn(
            "truncate",
            selectedDate ? "text-[var(--ink)] font-medium" : "text-[var(--muted)]"
          )}
        >
          {selectedDate ? format(selectedDate, "d MMM yyyy") : placeholder}
        </span>

        <CalendarIcon
          className={cn(
            "w-4 h-4 flex-shrink-0 transition-colors",
            isOpen ? "text-[var(--ink)]" : "text-[var(--muted)]"
          )}
        />
      </button>

      {isMounted &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <>
                {/* Mobile Bottom Sheet */}
                <div className="sm:hidden">
                  <m.button
                    type="button"
                    tabIndex={-1}
                    aria-label="Close birth date selector"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setIsOpen(false)}
                    className="fixed inset-0 bg-[var(--ink)]/50 backdrop-blur-sm z-[120] border-0 p-0 cursor-pointer w-full h-full"
                  />
                  <m.div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Select date of birth"
                    data-lenis-prevent
                    initial={{ y: "100%" }}
                    animate={{ y: 0 }}
                    exit={{ y: "100%" }}
                    transition={{ type: "spring", damping: 30, stiffness: 320 }}
                    className="fixed inset-x-0 bottom-0 z-[121] bg-white text-[var(--ink)] border-t border-[var(--ink)] p-5 rounded-t-[24px] pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[88vh] overflow-y-auto"
                  >
                    <div className="w-10 h-1 bg-[var(--rule)] rounded-full mx-auto mb-3.5" />
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--rule)]">
                      <div>
                        <span className="text-base font-bold text-[var(--ink)] tracking-tight">
                          Date of birth
                        </span>
                        <p className="text-[11px] text-[var(--muted)] mt-0.5">
                          Tap the month/year header to jump quickly
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Close birth date selector"
                        onClick={() => setIsOpen(false)}
                        className="w-8 h-8 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <BirthDateCalendarCore
                      selectedDate={selectedDate}
                      maxDateObj={maxDateObj}
                      onSelectDate={onChange}
                      onClear={() => onChange("")}
                      onClose={() => setIsOpen(false)}
                    />
                  </m.div>
                </div>

                {/* Desktop Portal Popover */}
                {popoverCoords && (
                  <m.div
                    ref={popoverRef}
                    role="dialog"
                    aria-label="Select date of birth"
                    data-lenis-prevent
                    initial={{ opacity: 0, y: popoverCoords.openUpward ? 8 : -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: popoverCoords.openUpward ? 8 : -8 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      position: "fixed",
                      left: popoverCoords.left,
                      ...(popoverCoords.openUpward
                        ? { bottom: popoverCoords.bottom }
                        : { top: popoverCoords.top }),
                    }}
                    className="hidden sm:block z-[120] w-[344px] bg-white border border-[var(--ink)] rounded-none rounded-br-[25px] p-5"
                  >
                    <BirthDateCalendarCore
                      selectedDate={selectedDate}
                      maxDateObj={maxDateObj}
                      onSelectDate={onChange}
                      onClear={() => onChange("")}
                      onClose={() => setIsOpen(false)}
                    />
                  </m.div>
                )}
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
