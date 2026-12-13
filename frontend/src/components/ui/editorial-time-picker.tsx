"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { ClockIcon, CloseIcon } from "@/components/ui/icons";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

const HOURS = Array.from({ length: 24 }, (_, idx) => String(idx).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, idx) => String(idx * 5).padStart(2, "0"));

interface FloatingTimePos {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  openUpward: boolean;
}

function computeTimePopoverPos(rect: DOMRect): FloatingTimePos {
  const pad = 12;
  const gap = 6;
  const width = Math.max(rect.width, 224);
  const estHeight = 256;

  const spaceBelow = window.innerHeight - rect.bottom - gap - pad;
  const spaceAbove = rect.top - gap - pad;
  const openUpward = spaceBelow < estHeight && spaceAbove > spaceBelow;
  const maxLeft = Math.max(pad, window.innerWidth - width - pad);
  const left = Math.min(Math.max(pad, rect.left), maxLeft);

  return openUpward
    ? { bottom: window.innerHeight - rect.top + gap, left, width, openUpward }
    : { top: rect.bottom + gap, left, width, openUpward };
}

function parseTimeParts(value: string): { hour: string; minute: string } {
  const m = /^(\d{2}):(\d{2})/.exec(value.trim());
  if (!m) return { hour: "", minute: "" };
  return { hour: m[1], minute: m[2] };
}

interface EditorialTimePickerProps {
  id?: string;
  value: string; // "HH:mm" or ""
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

export function EditorialTimePicker({
  id,
  value,
  onChange,
  placeholder = "Select time",
  ariaLabel = "Select time",
  clearable = false,
  disabled = false,
  className,
}: EditorialTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<FloatingTimePos | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const { hour, minute } = parseTimeParts(value);

  useLayoutEffect(() => {
    if (!open) return;
    const sync = () => {
      if (containerRef.current) {
        setPos(computeTimePopoverPos(containerRef.current.getBoundingClientRect()));
      }
    };
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, true);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pickHour = (nextHour: string) => {
    onChange(`${nextHour}:${minute || "00"}`);
  };

  const pickMinute = (nextMinute: string) => {
    onChange(`${hour || "09"}:${nextMinute}`);
    setOpen(false);
  };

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
          aria-label={ariaLabel}
          aria-expanded={open}
          onClick={() => {
            if (disabled) return;
            if (!open && containerRef.current) {
              setPos(computeTimePopoverPos(containerRef.current.getBoundingClientRect()));
            }
            setOpen((prev) => !prev);
          }}
          className="flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer disabled:cursor-not-allowed"
        >
          <ClockIcon className="h-4 w-4 shrink-0 text-[var(--muted)]" />
          <span
            className={cn(
              "truncate tabular-nums",
              value ? "font-medium text-[var(--ink)]" : "text-[var(--muted)]"
            )}
          >
            {value || placeholder}
          </span>
        </button>

        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            aria-label="Clear time"
            className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isMounted &&
        typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <m.div
                ref={popoverRef}
                role="dialog"
                aria-label={ariaLabel}
                data-search-portal="true"
                data-lenis-prevent
                initial={{ opacity: 0, y: pos.openUpward ? -6 : 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.openUpward ? -4 : 4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  top: pos.top,
                  bottom: pos.bottom,
                  left: pos.left,
                  width: pos.width,
                }}
                className="fixed z-[130] border border-[var(--ink)] bg-white rounded-none rounded-br-[22px] shadow-[0_18px_40px_rgba(32,33,33,0.14)] overflow-hidden"
              >
                <div className="grid grid-cols-2 border-b border-[var(--rule)] bg-[var(--panel-gray)]/60 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                  <div className="px-3 py-2 border-r border-[var(--rule)] text-center">Hour</div>
                  <div className="px-3 py-2 text-center">Minute</div>
                </div>
                <div className="grid grid-cols-2 h-52">
                  <div className="overflow-y-auto overscroll-contain border-r border-[var(--rule)] py-1">
                    {HOURS.map((h) => {
                      const active = h === hour;
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => pickHour(h)}
                          className={cn(
                            "w-full px-3 py-1.5 text-center text-xs tabular-nums transition-colors cursor-pointer",
                            active
                              ? "bg-[var(--ink)] text-white font-semibold"
                              : "text-[var(--ink)] hover:bg-[var(--panel-gray)]"
                          )}
                        >
                          {h}:00
                        </button>
                      );
                    })}
                  </div>
                  <div className="overflow-y-auto overscroll-contain py-1">
                    {MINUTES.map((min) => {
                      const active = min === minute;
                      return (
                        <button
                          key={min}
                          type="button"
                          onClick={() => pickMinute(min)}
                          className={cn(
                            "w-full px-3 py-1.5 text-center text-xs tabular-nums transition-colors cursor-pointer",
                            active
                              ? "bg-[var(--ink)] text-white font-semibold"
                              : "text-[var(--ink)] hover:bg-[var(--panel-gray)]"
                          )}
                        >
                          :{min}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

interface EditorialDateTimePickerProps {
  id?: string;
  value: string; // "YYYY-MM-DDTHH:mm" or ""
  onChange: (value: string) => void;
  label?: string;
  minDate?: string;
  allowPastDates?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Combines EditorialDatePicker + EditorialTimePicker into a single YYYY-MM-DDTHH:mm control,
 * replacing native <input type="datetime-local">.
 */
export function EditorialDateTimePicker({
  id,
  value,
  onChange,
  label = "Schedule",
  minDate,
  allowPastDates = false,
  disabled = false,
  className,
}: EditorialDateTimePickerProps) {
  const [datePart = "", rawTime = ""] = value ? value.split("T") : ["", ""];
  const timePart = rawTime.slice(0, 5);

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(`${nextDate}T${timePart || "09:00"}`);
  };

  const handleTimeChange = (nextTime: string) => {
    if (!datePart) {
      const today = new Date().toISOString().slice(0, 10);
      onChange(`${today}T${nextTime || "09:00"}`);
      return;
    }
    onChange(`${datePart}T${nextTime || "00:00"}`);
  };

  return (
    <div className={cn("grid grid-cols-1 sm:grid-cols-[1.35fr_0.9fr] gap-2", className)}>
      <EditorialDatePicker
        id={id}
        value={datePart}
        onChange={handleDateChange}
        label={label}
        placeholder="Select date"
        minDate={minDate}
        allowPastDates={allowPastDates}
        disabled={disabled}
      />
      <EditorialTimePicker
        value={timePart}
        onChange={handleTimeChange}
        placeholder="HH:mm"
        ariaLabel={`${label} time`}
        disabled={disabled}
      />
    </div>
  );
}
