"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { format, parseISO, startOfDay } from "date-fns";
import { useLenis } from "lenis/react";
import { CalendarIcon } from "@/components/ui/icons";
import {
  BirthDatePortalSheet,
  type PopoverCoords,
} from "@/components/ui/birth-date-calendar";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

interface BirthDatePickerProps {
  id?: string;
  value: string;
  maxDate?: string;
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

function computePopoverCoords(trigger: HTMLButtonElement): PopoverCoords {
  const rect = trigger.getBoundingClientRect();
  const popoverWidth = 344;
  const estimatedHeight = 390;
  const spaceBelow = window.innerHeight - rect.bottom;
  const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;
  const left = Math.max(16, Math.min(rect.left, window.innerWidth - popoverWidth - 16));
  return openUpward
    ? { bottom: window.innerHeight - rect.top + 10, left, openUpward: true }
    : { top: rect.bottom + 10, left, openUpward: false };
}

function getTriggerStateClass(disabled: boolean, isOpen: boolean, hasError: boolean): string {
  if (disabled) {
    return "opacity-50 cursor-not-allowed bg-[var(--panel-gray)] border-[var(--rule)]";
  }
  if (isOpen) return "cursor-pointer bg-white border-[var(--ink)]";
  if (hasError) return "cursor-pointer bg-[var(--status-alert-bg)]/40 border-[var(--status-alert)]";
  return "cursor-pointer bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 border-[var(--rule)]";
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
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const selectedDate = useMemo(() => parseSafeIso(value), [value]);
  const maxDateObj = useMemo(
    () => parseSafeIso(maxDate) ?? startOfDay(new Date()),
    [maxDate]
  );

  const updatePopoverPosition = useCallback(() => {
    if (triggerRef.current) {
      setPopoverCoords(computePopoverCoords(triggerRef.current));
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const isMobile = window.innerWidth < 640;
    const previousOverflow = document.body.style.overflow;
    if (isMobile) {
      lenis?.stop();
      document.body.style.overflow = "hidden";
    } else {
      updatePopoverPosition();
    }

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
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
        document.body.style.overflow = previousOverflow;
        lenis?.start();
      }
    };
  }, [isOpen, lenis, updatePopoverPosition]);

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
          getTriggerStateClass(disabled, isOpen, hasError)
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
          <BirthDatePortalSheet
            isOpen={isOpen}
            popoverCoords={popoverCoords}
            popoverRef={popoverRef}
            selectedDate={selectedDate}
            maxDateObj={maxDateObj}
            onSelectDate={onChange}
            onClear={() => onChange("")}
            onClose={() => setIsOpen(false)}
          />,
          document.body
        )}
    </>
  );
}
