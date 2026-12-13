"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { format, parseISO } from "date-fns";
import { AnimatePresence, m } from "motion/react";
import { CalendarIcon, CloseIcon } from "@/components/ui/icons";
import { CustomFlightCalendar } from "@/components/flights/custom-flight-calendar";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

interface EditorialDatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  minDate?: string;
  allowPastDates?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

interface FloatingPopoverPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

function computeEditorialDatePosition(rect: DOMRect): FloatingPopoverPosition {
  const viewportPadding = 12;
  const gap = 8;
  const width = Math.min(350, window.innerWidth - viewportPadding * 2);
  const estimatedHeight = 460;

  const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPadding;
  const spaceAbove = rect.top - gap - viewportPadding;
  const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

  const maxHeight = Math.max(
    240,
    Math.min(520, openUpward ? spaceAbove : spaceBelow)
  );

  const maxLeft = Math.max(viewportPadding, window.innerWidth - width - viewportPadding);
  const left = Math.min(Math.max(viewportPadding, rect.left), maxLeft);

  return openUpward
    ? { bottom: window.innerHeight - rect.top + gap, left, width, maxHeight, openUpward }
    : { top: rect.bottom + gap, left, width, maxHeight, openUpward };
}

function formatDisplayDate(value: string): string | null {
  if (!value) return null;
  try {
    const parsed = parseISO(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return format(parsed, "EEE, d MMM yyyy");
  } catch {
    return value;
  }
}

function EditorialDatePortal({
  isMounted,
  open,
  popoverPos,
  popoverRef,
  label,
  value,
  minDate,
  allowPastDates,
  onSelect,
  onClose,
}: {
  isMounted: boolean;
  open: boolean;
  popoverPos: FloatingPopoverPosition | null;
  popoverRef: React.RefObject<HTMLDivElement | null>;
  label: string;
  value: string;
  minDate?: string;
  allowPastDates?: boolean;
  onSelect: (dateStr: string) => void;
  onClose: () => void;
}) {
  if (!isMounted || typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && popoverPos && (
        <m.div
          key="editorial-date-popover"
          ref={popoverRef}
          role="dialog"
          aria-label={`Choose ${label.toLowerCase()}`}
          data-search-portal="true"
          data-lenis-prevent
          initial={{ opacity: 0, y: popoverPos.openUpward ? -6 : 6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: popoverPos.openUpward ? -4 : 4, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          style={{
            top: popoverPos.top,
            bottom: popoverPos.bottom,
            left: popoverPos.left,
            width: popoverPos.width,
            maxHeight: popoverPos.maxHeight,
          }}
          className="fixed z-[130] overflow-y-auto overscroll-contain border border-[var(--ink)] bg-white p-4 rounded-none rounded-br-[24px] shadow-[0_20px_48px_rgba(32,33,33,0.14)]"
        >
          <CustomFlightCalendar
            departureDate={value}
            returnDate=""
            tripType="one-way"
            minDate={minDate}
            allowPastDates={allowPastDates}
            startLabel={label}
            onSelectDeparture={onSelect}
            onSelectReturn={() => {}}
            onConfirm={onClose}
          />
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function EditorialDatePicker({
  id,
  value,
  onChange,
  placeholder = "Select date",
  label = "Date",
  minDate,
  allowPastDates = false,
  clearable = false,
  disabled = false,
  className,
}: EditorialDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<FloatingPopoverPosition | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useLayoutEffect(() => {
    if (!open) return;
    const syncPosition = () => {
      const container = containerRef.current;
      if (!container) return;
      setPopoverPos(computeEditorialDatePosition(container.getBoundingClientRect()));
    };
    syncPosition();
    window.addEventListener("resize", syncPosition);
    window.addEventListener("scroll", syncPosition, true);
    return () => {
      window.removeEventListener("resize", syncPosition);
      window.removeEventListener("scroll", syncPosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const formatted = formatDisplayDate(value);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <div
        className={cn(
          "flex h-11 w-full items-center justify-between gap-2 border bg-white px-3.5 text-sm transition-colors",
          disabled
            ? "border-[var(--rule)] opacity-60 cursor-not-allowed"
            : open
              ? "border-[var(--ink)]"
              : "border-[var(--rule)] hover:border-[var(--ink)]"
        )}
      >
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            if (!open && containerRef.current) {
              setPopoverPos(
                computeEditorialDatePosition(containerRef.current.getBoundingClientRect())
              );
            }
            setOpen((prev) => !prev);
          }}
          aria-expanded={open}
          className="flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer disabled:cursor-not-allowed"
        >
          <CalendarIcon className="h-4 w-4 shrink-0 text-[var(--muted)]" />
          <span
            className={cn(
              "truncate tabular-nums",
              formatted ? "font-medium text-[var(--ink)]" : "text-[var(--muted)]"
            )}
          >
            {formatted ?? placeholder}
          </span>
        </button>
        {clearable && value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <EditorialDatePortal
        isMounted={isMounted}
        open={open}
        popoverPos={popoverPos}
        popoverRef={popoverRef}
        label={label}
        value={value}
        minDate={minDate}
        allowPastDates={allowPastDates}
        onSelect={(dateStr) => {
          onChange(dateStr);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
