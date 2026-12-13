"use client";

import { type RefObject, useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isSameDay,
  isSameMonth,
  setMonth,
  setYear,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { AnimatePresence, m } from "motion/react";
import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CloseIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const MIN_YEAR = 1910;
const DEFAULT_OPEN_YEAR = 1995;

type PickerView = "days" | "months" | "years";

export interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  openUpward: boolean;
}

function getNavLabel(view: PickerView, direction: "prev" | "next"): string {
  if (view === "years") return direction === "prev" ? "Previous years" : "Next years";
  if (view === "months") return direction === "prev" ? "Previous year" : "Next year";
  return direction === "prev" ? "Previous month" : "Next month";
}

function getHeaderLabel(
  view: PickerView,
  yearWindowStart: number,
  maxYear: number,
  cursorMonth: Date
): string {
  if (view === "years") {
    return `${Math.max(MIN_YEAR, yearWindowStart)} – ${Math.min(maxYear, yearWindowStart + 11)}`;
  }
  if (view === "months") return String(cursorMonth.getFullYear());
  return format(cursorMonth, "MMMM yyyy");
}

function YearsGrid({
  yearsGrid,
  maxYear,
  maxDateObj,
  selectedDate,
  cursorMonth,
  yearWindowStart,
  onPickYear,
}: {
  yearsGrid: number[];
  maxYear: number;
  maxDateObj: Date;
  selectedDate: Date | null;
  cursorMonth: Date;
  yearWindowStart: number;
  onPickYear: (year: number) => void;
}) {
  return (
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
            onClick={() => onPickYear(year)}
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
      <span className="sr-only">{maxDateObj.getFullYear()}</span>
    </m.div>
  );
}

function MonthsGrid({
  cursorMonth,
  maxDateObj,
  selectedDate,
  onPickMonth,
}: {
  cursorMonth: Date;
  maxDateObj: Date;
  selectedDate: Date | null;
  onPickMonth: (monthIdx: number) => void;
}) {
  return (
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
            onClick={() => onPickMonth(idx)}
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
  );
}

function DaysGrid({
  cursorMonth,
  calendarDays,
  maxDateObj,
  selectedDate,
  onPickDay,
}: {
  cursorMonth: Date;
  calendarDays: Date[];
  maxDateObj: Date;
  selectedDate: Date | null;
  onPickDay: (iso: string) => void;
}) {
  return (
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
                onClick={() => onPickDay(format(day, "yyyy-MM-dd"))}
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
  );
}

export function BirthDateCalendarCore({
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
    if (view === "years" && canGoPrevYearPage) {
      setYearWindowStart((y) => Math.max(MIN_YEAR, y - 12));
    } else if (view === "months" && cursorMonth.getFullYear() > MIN_YEAR) {
      setCursorMonth((curr) => setYear(curr, curr.getFullYear() - 1));
    } else if (view === "days" && canGoPrevMonth) {
      setCursorMonth((curr) => subMonths(curr, 1));
    }
  };

  const handleNextNav = () => {
    if (view === "years" && canGoNextYearPage) {
      setYearWindowStart((y) => y + 12);
    } else if (view === "months" && cursorMonth.getFullYear() < maxYear) {
      setCursorMonth((curr) => setYear(curr, curr.getFullYear() + 1));
    } else if (view === "days" && canGoNextMonth) {
      setCursorMonth((curr) => addMonths(curr, 1));
    }
  };

  return (
    <div className="w-full bg-white text-[var(--ink)] font-sans select-none tabular-nums">
      <div className="flex items-center justify-between pb-3.5 border-b border-[var(--rule)]">
        <button
          type="button"
          onClick={handlePrevNav}
          disabled={prevDisabled}
          aria-label={getNavLabel(view, "prev")}
          className="w-9 h-9 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <CaretLeftIcon className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleHeaderToggle}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold text-[var(--ink)] hover:bg-[var(--panel-gray)] transition-colors cursor-pointer"
        >
          <span>{getHeaderLabel(view, yearWindowStart, maxYear, cursorMonth)}</span>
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
          aria-label={getNavLabel(view, "next")}
          className="w-9 h-9 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <CaretRightIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="pt-3.5 pb-4 min-h-[252px]">
        <AnimatePresence mode="wait" initial={false}>
          {view === "years" && (
            <YearsGrid
              yearsGrid={yearsGrid}
              maxYear={maxYear}
              maxDateObj={maxDateObj}
              selectedDate={selectedDate}
              cursorMonth={cursorMonth}
              yearWindowStart={yearWindowStart}
              onPickYear={(year) => {
                const clampedMonth =
                  year === maxYear && cursorMonth.getMonth() > maxDateObj.getMonth()
                    ? maxDateObj.getMonth()
                    : cursorMonth.getMonth();
                setCursorMonth(startOfMonth(new Date(year, clampedMonth, 1)));
                setView("months");
              }}
            />
          )}

          {view === "months" && (
            <MonthsGrid
              cursorMonth={cursorMonth}
              maxDateObj={maxDateObj}
              selectedDate={selectedDate}
              onPickMonth={(idx) => {
                setCursorMonth(startOfMonth(setMonth(cursorMonth, idx)));
                setView("days");
              }}
            />
          )}

          {view === "days" && (
            <DaysGrid
              cursorMonth={cursorMonth}
              calendarDays={calendarDays}
              maxDateObj={maxDateObj}
              selectedDate={selectedDate}
              onPickDay={(iso) => {
                onSelectDate(iso);
                onClose();
              }}
            />
          )}
        </AnimatePresence>
      </div>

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

export function BirthDatePortalSheet({
  isOpen,
  popoverCoords,
  popoverRef,
  selectedDate,
  maxDateObj,
  onSelectDate,
  onClear,
  onClose,
}: {
  isOpen: boolean;
  popoverCoords: PopoverCoords | null;
  popoverRef: RefObject<HTMLDivElement | null>;
  selectedDate: Date | null;
  maxDateObj: Date;
  onSelectDate: (iso: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <div className="sm:hidden">
            <m.button
              type="button"
              tabIndex={-1}
              aria-label="Close birth date selector"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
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
              className="fixed inset-x-0 bottom-0 z-[121] bg-white text-[var(--ink)] border-t border-[var(--ink)] p-5 rounded-t-[24px] pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[88vh] overflow-y-auto overscroll-contain"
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
                  onClick={onClose}
                  className="w-8 h-8 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
              <BirthDateCalendarCore
                selectedDate={selectedDate}
                maxDateObj={maxDateObj}
                onSelectDate={onSelectDate}
                onClear={onClear}
                onClose={onClose}
              />
            </m.div>
          </div>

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
                onSelectDate={onSelectDate}
                onClear={onClear}
                onClose={onClose}
              />
            </m.div>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
