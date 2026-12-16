"use client";

import { useLayoutEffect, useState } from "react";
import Image from "next/image";
import { m } from "motion/react";
import { SearchIcon, CloseIcon } from "@/components/ui/icons";
import { resolveAirportImageUrl } from "@/lib/airports-data";
import { useViewportPopoverShift } from "@/lib/use-viewport-popover";
import { Airport } from "@/types/flights";
import { cn } from "@/lib/utils";

interface AirportSearchInputProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSubmitFirst?: () => void;
  containerClassName: string;
  clearButtonClassName: string;
  autoFocus?: boolean;
}

function AirportSearchInput({
  query,
  onQueryChange,
  onSubmitFirst,
  containerClassName,
  clearButtonClassName,
  autoFocus = false,
}: AirportSearchInputProps) {
  return (
    <div className={containerClassName}>
      <SearchIcon className="w-4 h-4 text-[var(--muted)] flex-shrink-0" />
      <input
        type="text"
        autoFocus={autoFocus}
        aria-label="Search airports by city, airport, or code"
        placeholder="Search by city, airport, or code..."
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onSubmitFirst) {
            e.preventDefault();
            onSubmitFirst();
          }
        }}
        className="w-full bg-transparent text-xs font-medium outline-none text-[var(--ink)] placeholder:text-[var(--muted)]"
      />
      {query.length > 0 && (
        <button
          type="button"
          onClick={() => onQueryChange("")}
          aria-label="Clear search query"
          className={clearButtonClassName}
        >
          <CloseIcon className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
}

function AirportOptionRow({
  airport,
  isSelected,
  onHover,
  onSelect,
}: {
  airport: Airport;
  isSelected: boolean;
  onHover?: (iata: string) => void;
  onSelect: (iata: string) => void;
}) {
  return (
    <button
      type="button"
      onMouseEnter={onHover ? () => onHover(airport.iataCode) : undefined}
      onFocus={onHover ? () => onHover(airport.iataCode) : undefined}
      onClick={() => onSelect(airport.iataCode)}
      className={cn(
        "w-full p-3 text-left flex items-center justify-between gap-2 hover:bg-[var(--panel-gray)] transition-colors cursor-pointer min-h-[52px] focus:outline-none focus-visible:bg-[var(--panel-gray)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ink)]",
        isSelected ? "bg-[var(--panel-gray)]" : ""
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-sans font-bold text-xs w-10 text-center py-1 bg-white border border-[var(--rule)] text-[var(--ink)] flex-shrink-0">
          {airport.iataCode}
        </span>
        <div className="min-w-0">
          <div className="font-bold text-sm text-[var(--ink)] truncate">
            {airport.city}
          </div>
          <div className="text-[11px] text-[var(--muted)] truncate">
            {airport.name}
          </div>
        </div>
      </div>
      <span className="text-[11px] text-[var(--muted)] font-medium flex-shrink-0">
        {airport.country}
      </span>
    </button>
  );
}

function AirportPreviewCard({ airport }: { airport: Airport }) {
  const previewSrc = resolveAirportImageUrl(airport.iataCode, airport.imageUrl);

  return (
    <div className="hidden sm:flex w-[220px] flex-shrink-0 flex-col justify-between border-l border-[var(--rule)] bg-white p-3.5">
      <div className="relative w-full aspect-[4/5] bg-[var(--panel-gray)] overflow-hidden rounded-none rounded-br-[25px]">
        {previewSrc && (
          <Image
            key={airport.iataCode}
            src={previewSrc}
            alt={`${airport.city}, ${airport.country}`}
            fill
            sizes="220px"
            unoptimized={previewSrc.startsWith("https://images.unsplash.com/")}
            className="object-cover"
          />
        )}
      </div>

      <div className="pt-3 flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[var(--ink)] leading-tight truncate">
            {airport.city}
          </div>
          <div className="text-xs text-[var(--muted)] truncate mt-0.5">
            {airport.country}
          </div>
        </div>
        <span className="text-xs font-bold text-[var(--ink)] flex-shrink-0">
          {airport.iataCode}
        </span>
      </div>
    </div>
  );
}

export interface AirportDropdownViewProps {
  airports: Airport[];
  selectedIata: string;
  previewAirport: Airport | undefined;
  query: string;
  title?: string;
  onQueryChange: (val: string) => void;
  onHoverAirport: (iata: string) => void;
  onSelectAirport: (iata: string) => void;
  onClose: () => void;
}

export function AirportMobileSheet({
  airports,
  selectedIata,
  query,
  title,
  onQueryChange,
  onSelectAirport,
  onClose,
}: Omit<AirportDropdownViewProps, "previewAirport" | "onHoverAirport">) {
  return (
    <div data-search-portal="true" className="sm:hidden">
      <m.button
        type="button"
        tabIndex={-1}
        aria-label="Close airport selector"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="fixed inset-0 bg-[var(--ink)]/50 backdrop-blur-sm z-[100] border-0 p-0 cursor-pointer w-full h-full"
      />

      <m.div
        role="dialog"
        aria-modal="true"
        aria-label={title || "Select airport hub"}
        data-lenis-prevent
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 320 }}
        className="fixed inset-x-0 bottom-0 z-[101] bg-white text-[var(--ink)] border-t border-[var(--rule)] p-5 rounded-t-[28px] pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[88vh] flex flex-col"
      >
        <div className="w-10 h-1 bg-[var(--rule)] rounded-full mx-auto mb-3.5" />

        <div className="flex items-center justify-between pb-3.5 mb-3 border-b border-[var(--rule)] flex-shrink-0">
          <div>
            <span className="text-base font-bold text-[var(--ink)] tracking-tight">
              {title || "Select Airport"}
            </span>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Search by city, airport name, or IATA code
            </p>
          </div>
          <button
            type="button"
            aria-label="Close airport selector"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <AirportSearchInput
          query={query}
          onQueryChange={onQueryChange}
          onSubmitFirst={airports[0] ? () => onSelectAirport(airports[0].iataCode) : undefined}
          containerClassName="p-2.5 bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none flex items-center gap-2 mb-2 flex-shrink-0 transition-colors focus-within:border-[var(--ink)]"
          clearButtonClassName="w-5 h-5 rounded-full bg-[var(--rule)] flex items-center justify-center text-[var(--ink)] flex-shrink-0 cursor-pointer"
        />

        {!query.trim() && airports.length > 0 && (
          <div className="flex items-center gap-1.5 py-1.5 overflow-x-auto no-scrollbar flex-shrink-0 border-b border-[var(--rule)] mb-1">
            <span className="text-[11px] font-bold text-[var(--muted)] flex-shrink-0 mr-0.5">
              Top hubs:
            </span>
            {airports.slice(0, 9).map((hub) => {
              const code = hub.iataCode;
              const isSelected = code === selectedIata;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectAirport(code)}
                  className={cn(
                    "px-2.5 py-1 text-xs font-bold rounded-full border transition-colors cursor-pointer flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2",
                    isSelected
                      ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                      : "bg-[var(--panel-gray)]/60 text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
                  )}
                >
                  {code}
                </button>
              );
            })}
          </div>
        )}

        <div
          data-lenis-prevent
          className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[var(--rule)]"
        >
          {airports.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--muted)]">
              No matching airports
            </div>
          ) : (
            airports.map((airport) => (
              <AirportOptionRow
                key={airport.iataCode}
                airport={airport}
                isSelected={airport.iataCode === selectedIata}
                onSelect={onSelectAirport}
              />
            ))
          )}
        </div>
      </m.div>
    </div>
  );
}

export function AirportDesktopPopover({
  airports,
  selectedIata,
  previewAirport,
  query,
  title,
  onQueryChange,
  onHoverAirport,
  onSelectAirport,
}: AirportDropdownViewProps) {
  const { ref: popoverRef, shiftX } = useViewportPopoverShift<HTMLDivElement>();
  const [placement, setPlacement] = useState<{ openUpward: boolean; maxHeight: number }>({
    openUpward: false,
    maxHeight: 360,
  });

  useLayoutEffect(() => {
    const syncPlacement = () => {
      const parent = popoverRef.current?.parentElement;
      if (!parent || typeof window === "undefined") return;
      const rect = parent.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 14;
      const spaceAbove = rect.top - 14;
      const openUpward = spaceBelow < 360 && spaceAbove >= spaceBelow - 16;
      const available = openUpward ? spaceAbove : spaceBelow;
      setPlacement({
        openUpward,
        maxHeight: Math.max(200, Math.min(360, Math.floor(available))),
      });
    };
    syncPlacement();
    window.addEventListener("resize", syncPlacement);
    window.addEventListener("scroll", syncPlacement, true);
    return () => {
      window.removeEventListener("resize", syncPlacement);
      window.removeEventListener("scroll", syncPlacement, true);
    };
  }, [popoverRef]);

  return (
    <div
      ref={popoverRef}
      style={shiftX !== 0 ? { transform: `translateX(${shiftX}px)` } : undefined}
      className={cn(
        "hidden sm:block absolute left-0 z-50 w-[580px] max-w-[calc(100vw-2rem)]",
        placement.openUpward ? "bottom-full mb-2.5" : "top-full mt-2.5"
      )}
    >
      <m.div
        role="dialog"
        aria-label={title || "Select airport hub"}
        data-lenis-prevent
        initial={{ opacity: 0, y: placement.openUpward ? 6 : -6, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: placement.openUpward ? 4 : -4, scale: 0.98 }}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        style={{ maxHeight: placement.maxHeight }}
        className={cn(
          "flex w-full bg-white border border-[var(--ink)] rounded-none rounded-br-[25px] overflow-hidden flex-col shadow-[0_20px_48px_-20px_rgba(9,15,19,0.2)]",
          placement.openUpward ? "origin-bottom-left" : "origin-top-left"
        )}
      >
        <div className="flex flex-col sm:flex-row flex-1 overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <AirportSearchInput
              query={query}
              onQueryChange={onQueryChange}
              onSubmitFirst={airports[0] ? () => onSelectAirport(airports[0].iataCode) : undefined}
              autoFocus
              containerClassName="p-3 bg-[var(--panel-gray)] border-b border-[var(--rule)] flex items-center gap-2 flex-shrink-0 transition-colors focus-within:border-[var(--ink)]"
              clearButtonClassName="w-4 h-4 rounded-full bg-[var(--rule)] flex items-center justify-center text-[var(--ink)] flex-shrink-0 cursor-pointer"
            />

            <div
              data-lenis-prevent
              className="max-h-[300px] overflow-y-auto overscroll-contain divide-y divide-[var(--rule)]"
            >
              {airports.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--muted)]">
                  No matching airports
                </div>
              ) : (
                airports.map((airport) => (
                  <AirportOptionRow
                    key={airport.iataCode}
                    airport={airport}
                    isSelected={airport.iataCode === selectedIata}
                    onHover={onHoverAirport}
                    onSelect={onSelectAirport}
                  />
                ))
              )}
            </div>
          </div>

          {previewAirport && <AirportPreviewCard airport={previewAirport} />}
        </div>
      </m.div>
    </div>
  );
}
