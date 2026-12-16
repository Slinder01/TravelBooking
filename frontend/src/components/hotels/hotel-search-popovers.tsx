"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import {
  BedIcon,
  CaretDownIcon,
  CheckIcon,
  CloseIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { CustomFlightCalendar } from "@/components/flights/custom-flight-calendar";
import { OFFICIAL_AIRPORTS, resolveAirportImageUrl } from "@/lib/airports-data";
import { useViewportPopoverShift } from "@/lib/use-viewport-popover";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

/* ─── 1. Custom Voya Select Dropdown (replaces native <select>) ─── */

export interface VoyaSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface HotelSelectDropdownProps {
  value: string;
  options: VoyaSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}

interface FloatingMenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

function computeSelectMenuPosition(rect: DOMRect): FloatingMenuPosition {
  const viewportPadding = 12;
  const gap = 6;
  const preferredMaxHeight = 256;
  const width = Math.max(rect.width, 220);

  const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPadding;
  const spaceAbove = rect.top - gap - viewportPadding;
  const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

  const maxHeight = Math.max(
    120,
    Math.min(preferredMaxHeight, openUpward ? spaceAbove : spaceBelow)
  );

  const maxLeft = Math.max(viewportPadding, window.innerWidth - width - viewportPadding);
  const left = Math.min(Math.max(viewportPadding, rect.left), maxLeft);

  return openUpward
    ? { bottom: window.innerHeight - rect.top + gap, left, width, maxHeight, openUpward }
    : { top: rect.bottom + gap, left, width, maxHeight, openUpward };
}

function SelectMenuPortal({
  isMounted,
  open,
  menuPos,
  menuRef,
  ariaLabel,
  options,
  value,
  onSelect,
}: {
  isMounted: boolean;
  open: boolean;
  menuPos: FloatingMenuPosition | null;
  menuRef: React.RefObject<HTMLDivElement | null>;
  ariaLabel: string;
  options: VoyaSelectOption[];
  value: string;
  onSelect: (val: string) => void;
}) {
  if (!isMounted || typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && menuPos && (
        <m.div
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel}
          data-search-portal="true"
          data-lenis-prevent
          initial={{ opacity: 0, y: menuPos.openUpward ? -6 : 6, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: menuPos.openUpward ? -4 : 4, scale: 0.985 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          style={{
            top: menuPos.top,
            bottom: menuPos.bottom,
            left: menuPos.left,
            width: menuPos.width,
            maxHeight: menuPos.maxHeight,
          }}
          className="fixed z-[130] overflow-y-auto overscroll-contain bg-white border border-[var(--ink)] rounded-none rounded-br-[22px] shadow-[0_18px_40px_rgba(32,33,33,0.12)] py-1.5"
        >
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <button
                key={option.value || "__empty"}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => onSelect(option.value)}
                className={cn(
                  "w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer",
                  selected
                    ? "bg-[var(--ink)] text-white"
                    : "text-[var(--ink)] hover:bg-[var(--panel-gray)]"
                )}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{option.label}</div>
                  {option.sublabel && (
                    <div
                      className={cn(
                        "text-[11px] truncate",
                        selected ? "text-white/75" : "text-[var(--muted)]"
                      )}
                    >
                      {option.sublabel}
                    </div>
                  )}
                </div>
                {selected && <CheckIcon className="w-4 h-4 text-white shrink-0" />}
              </button>
            );
          })}
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function HotelSelectDropdown({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "Select option",
  className,
}: HotelSelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<FloatingMenuPosition | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useLayoutEffect(() => {
    if (!open) return;
    const syncPosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      setMenuPos(computeSelectMenuPosition(trigger.getBoundingClientRect()));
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
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const active = options.find((opt) => opt.value === value);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open && triggerRef.current) {
            setMenuPos(computeSelectMenuPosition(triggerRef.current.getBoundingClientRect()));
          }
          setOpen((prev) => !prev);
        }}
        className={cn(
          "w-full h-11 px-4 bg-white border transition-colors flex items-center justify-between gap-2 text-sm text-left cursor-pointer rounded-none",
          open ? "border-[var(--ink)]" : "border-[var(--rule)] hover:border-[var(--ink)]"
        )}
      >
        <span className={cn("truncate", active ? "text-[var(--ink)] font-medium" : "text-[var(--muted)]")}>
          {active?.label ?? placeholder}
        </span>
        <CaretDownIcon
          className={cn(
            "w-4 h-4 text-[var(--muted)] shrink-0 transition-transform duration-200",
            open && "rotate-180 text-[var(--ink)]"
          )}
        />
      </button>

      <SelectMenuPortal
        isMounted={isMounted}
        open={open}
        menuPos={menuPos}
        menuRef={menuRef}
        ariaLabel={ariaLabel}
        options={options}
        value={value}
        onSelect={(val) => {
          onChange(val);
          setOpen(false);
        }}
      />
    </div>
  );
}

/* ─── 2. Hotel Destination Split Dropdown (Cities + Free-text hotel query) ─── */

interface HotelDestinationPopoverProps {
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

export function HotelDestinationPopover({
  value,
  onSelect,
  onClose,
}: HotelDestinationPopoverProps) {
  const [query, setQuery] = useState(value);
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { ref: popoverRef, shiftX } = useViewportPopoverShift<HTMLDivElement>();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return OFFICIAL_AIRPORTS;
    return OFFICIAL_AIRPORTS.filter(
      (a) =>
        a.city.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q) ||
        a.iataCode.toLowerCase().includes(q)
    );
  }, [query]);

  const previewCity = useMemo(() => {
    if (hoveredCode) {
      return OFFICIAL_AIRPORTS.find((a) => a.iataCode === hoveredCode) ?? OFFICIAL_AIRPORTS[0];
    }
    return filteredCities[0] ?? OFFICIAL_AIRPORTS[0];
  }, [hoveredCode, filteredCities]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const trimmed = query.trim();
  const hasExactCity = OFFICIAL_AIRPORTS.some(
    (a) => a.city.toLowerCase() === trimmed.toLowerCase()
  );

  return (
    <m.div
      ref={popoverRef}
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.985 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      style={shiftX ? { x: shiftX } : undefined}
      className="absolute left-0 top-[calc(100%+10px)] z-50 w-[min(560px,calc(100vw-2rem))] bg-white border border-[var(--ink)] rounded-none rounded-br-[28px] shadow-[0_24px_60px_rgba(32,33,33,0.14)] overflow-hidden grid grid-cols-1 md:grid-cols-[1.25fr_1fr]"
    >
      <div className="flex flex-col border-b md:border-b-0 md:border-r border-[var(--rule)]">
        <div className="p-3 border-b border-[var(--rule)] flex items-center gap-2.5 bg-[var(--panel-gray)]/40">
          <SearchIcon className="w-4 h-4 text-[var(--muted)] shrink-0" />
          <label
            htmlFor="hotel-destination-search-input"
            className="sr-only"
          >
            Destination
          </label>
          <input
            ref={inputRef}
            id="hotel-destination-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSelect(trimmed);
                onClose();
              }
            }}
            placeholder="Search city or hotel name..."
            className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onSelect("");
              }}
              aria-label="Clear destination"
              className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div
          data-lenis-prevent
          className="max-h-[294px] overflow-y-auto overscroll-contain divide-y divide-[var(--rule)]/70"
        >
          {trimmed && !hasExactCity && (
            <button
              type="button"
              onClick={() => {
                onSelect(trimmed);
                onClose();
              }}
              className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-[var(--panel-gray)] transition-colors cursor-pointer"
            >
              <SearchIcon className="w-4 h-4 text-[var(--ink)] shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--ink)] truncate">
                  Search &ldquo;{trimmed}&rdquo;
                </div>
                <div className="text-xs text-[var(--muted)]">
                  Match hotel name or city
                </div>
              </div>
            </button>
          )}

          {filteredCities.map((city) => {
            const isSelected = value.trim().toLowerCase() === city.city.toLowerCase();
            return (
              <button
                key={city.iataCode}
                type="button"
                onMouseEnter={() => setHoveredCode(city.iataCode)}
                onFocus={() => setHoveredCode(city.iataCode)}
                onClick={() => {
                  onSelect(city.city);
                  onClose();
                }}
                className={cn(
                  "w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer",
                  isSelected
                    ? "bg-[var(--ink)] text-white"
                    : "hover:bg-[var(--panel-gray)] text-[var(--ink)]"
                )}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{city.city}</div>
                  <div
                    className={cn(
                      "text-xs truncate mt-0.5",
                      isSelected ? "text-white/75" : "text-[var(--muted)]"
                    )}
                  >
                    {city.country}
                  </div>
                </div>
                {isSelected && <CheckIcon className="w-4 h-4 text-white shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Preview Pane */}
      <div className="hidden md:flex flex-col justify-between p-4 bg-[var(--panel-gray)]/30">
        <div className="relative w-full flex-1 min-h-[210px] overflow-hidden rounded-none rounded-br-[22px] bg-[var(--panel-gray)]">
          {resolveAirportImageUrl(previewCity.iataCode) && (
            <Image
              key={previewCity.iataCode}
              src={resolveAirportImageUrl(previewCity.iataCode) as string}
              alt={previewCity.city}
              fill
              sizes="220px"
              unoptimized={(resolveAirportImageUrl(previewCity.iataCode) as string).startsWith("https://images.unsplash.com/")}
              className="object-cover"
            />
          )}
        </div>
        <div className="pt-3 flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold text-[var(--ink)] truncate">{previewCity.city}</div>
            <div className="text-xs text-[var(--muted)] truncate">{previewCity.country}</div>
          </div>
          <span className="text-xs font-semibold text-[var(--ink)] shrink-0">{previewCity.iataCode}</span>
        </div>
      </div>
    </m.div>
  );
}

/* ─── 3. Hotel Check-in / Check-out Custom Calendar Popover ─── */

interface HotelDateRangePopoverProps {
  checkIn: string;
  checkOut: string;
  onSelectCheckIn: (date: string) => void;
  onSelectCheckOut: (date: string) => void;
  onClose: () => void;
}

function computeCalendarPopoverPosition(
  rect: DOMRect,
  preferredWidth = 660,
  estimatedHeight = 440
): FloatingMenuPosition {
  const viewportPadding = 12;
  const gap = 10;
  const width = Math.min(preferredWidth, window.innerWidth - viewportPadding * 2);

  const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPadding;
  const spaceAbove = rect.top - gap - viewportPadding;
  const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

  const maxHeight = Math.max(
    260,
    Math.min(560, openUpward ? spaceAbove : spaceBelow)
  );

  const maxLeft = Math.max(viewportPadding, window.innerWidth - width - viewportPadding);
  const left = Math.min(Math.max(viewportPadding, rect.left), maxLeft);

  return openUpward
    ? { bottom: window.innerHeight - rect.top + gap, left, width, maxHeight, openUpward }
    : { top: rect.bottom + gap, left, width, maxHeight, openUpward };
}

export function HotelDateRangePopover({
  checkIn,
  checkOut,
  onSelectCheckIn,
  onSelectCheckOut,
  onClose,
}: HotelDateRangePopoverProps) {
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const lenis = useLenis();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [desktopPos, setDesktopPos] = useState<FloatingMenuPosition | null>(null);

  useLayoutEffect(() => {
    const syncPosition = () => {
      if (typeof window === "undefined" || window.innerWidth < 640) return;
      const anchor = anchorRef.current;
      if (!anchor) return;
      setDesktopPos(computeCalendarPopoverPosition(anchor.getBoundingClientRect()));
    };
    syncPosition();
    window.addEventListener("resize", syncPosition);
    window.addEventListener("scroll", syncPosition, true);
    return () => {
      window.removeEventListener("resize", syncPosition);
      window.removeEventListener("scroll", syncPosition, true);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || window.innerWidth >= 640) return;
    lenis?.stop();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      lenis?.start();
      document.body.style.overflow = prevOverflow;
    };
  }, [lenis]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const calendar = (
    <CustomFlightCalendar
      departureDate={checkIn}
      returnDate={checkOut}
      tripType="round-trip"
      minNights={1}
      startLabel="Check-in"
      endLabel="Check-out"
      onSelectDeparture={onSelectCheckIn}
      onSelectReturn={onSelectCheckOut}
      onConfirm={onClose}
    />
  );

  const mobileSheet = (
    <div data-search-portal="true" className="sm:hidden">
      <m.button
        type="button"
        tabIndex={-1}
        aria-label="Close date selector"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] cursor-default"
      />
      <m.div
        role="dialog"
        aria-modal="true"
        aria-label="Select check-in and check-out dates"
        data-lenis-prevent
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 36 }}
        className="fixed inset-x-0 bottom-0 z-[101] bg-white rounded-t-[28px] shadow-[0_-16px_48px_rgba(32,33,33,0.2)] max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-[var(--rule)] shrink-0">
          <div>
            <h3 className="text-lg font-bold text-[var(--ink)] tracking-tight">Select Stay Dates</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">Choose check-in and check-out</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
        <div data-lenis-prevent className="p-5 overflow-y-auto overscroll-contain">
          {calendar}
        </div>
      </m.div>
    </div>
  );

  const desktopPopover = desktopPos ? (
    <m.div
      role="dialog"
      aria-label="Select check-in and check-out dates"
      data-search-portal="true"
      data-lenis-prevent
      initial={{ opacity: 0, y: desktopPos.openUpward ? -8 : 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: desktopPos.openUpward ? -6 : 6, scale: 0.985 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      style={{
        top: desktopPos.top,
        bottom: desktopPos.bottom,
        left: desktopPos.left,
        width: desktopPos.width,
        maxHeight: desktopPos.maxHeight,
      }}
      className="hidden sm:block fixed z-[130] overflow-y-auto overscroll-contain bg-white border border-[var(--ink)] rounded-none rounded-br-[28px] shadow-[0_24px_60px_rgba(32,33,33,0.14)] p-5"
    >
      {calendar}
    </m.div>
  ) : null;

  return (
    <>
      <span
        ref={anchorRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      />
      {isMounted && createPortal(mobileSheet, document.body)}
      {isMounted && desktopPopover && createPortal(desktopPopover, document.body)}
    </>
  );
}

/* ─── 4. Hotel Guests & Rooms Stepper Popover ─── */

interface HotelGuestsPopoverProps {
  guests: number;
  rooms: number;
  onChangeGuests: (n: number) => void;
  onChangeRooms: (n: number) => void;
  onClose: () => void;
}

export function HotelGuestsPopover({
  guests,
  rooms,
  onChangeGuests,
  onChangeRooms,
  onClose,
}: HotelGuestsPopoverProps) {
  const { ref: popoverRef, shiftX } = useViewportPopoverShift<HTMLDivElement>();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const rows = [
    {
      label: "Guests",
      sublabel: "Total travelers staying",
      value: guests,
      min: 1,
      max: 16,
      onChange: onChangeGuests,
      icon: UsersIcon,
    },
    {
      label: "Rooms",
      sublabel: "Number of rooms needed",
      value: rooms,
      min: 1,
      max: 8,
      onChange: onChangeRooms,
      icon: BedIcon,
    },
  ];

  return (
    <m.div
      ref={popoverRef}
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.985 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      style={shiftX ? { x: shiftX } : undefined}
      className="absolute right-0 top-[calc(100%+10px)] z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white border border-[var(--ink)] rounded-none rounded-br-[25px] shadow-[0_24px_60px_rgba(32,33,33,0.14)] p-5"
    >
      <div className="divide-y divide-[var(--rule)]">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <div key={row.label} className="py-3.5 first:pt-0 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--ink)]">{row.label}</div>
                  <div className="text-xs text-[var(--muted)]">{row.sublabel}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 bg-[var(--panel-gray)]/70 border border-[var(--rule)] rounded-full p-1 tabular-nums">
                <button
                  type="button"
                  disabled={row.value <= row.min}
                  onClick={() => row.onChange(Math.max(row.min, row.value - 1))}
                  aria-label={`Decrease ${row.label.toLowerCase()}`}
                  className="w-7 h-7 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-bold text-[var(--ink)]">
                  {row.value}
                </span>
                <button
                  type="button"
                  disabled={row.value >= row.max}
                  onClick={() => row.onChange(Math.min(row.max, row.value + 1))}
                  aria-label={`Increase ${row.label.toLowerCase()}`}
                  className="w-7 h-7 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="mt-4 w-full h-11 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold transition-colors cursor-pointer"
      >
        Done
      </button>
    </m.div>
  );
}
