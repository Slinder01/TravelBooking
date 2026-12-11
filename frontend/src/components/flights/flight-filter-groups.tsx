"use client";

import { useMemo } from "react";
import { m } from "motion/react";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { AirplaneIcon, CheckIcon, MoonStarsIcon, SunIcon, SunriseIcon } from "@/components/ui/icons";
import { CabinClass, Flight } from "@/types/flights";
import { cn, formatCurrency } from "@/lib/utils";

export interface FilterState {
  directOnly: boolean;
  selectedAirlines: string[];
  selectedCabins: CabinClass[];
  maxPrice: number | null;
  timeOfDay: ("morning" | "afternoon" | "evening")[];
}

interface AirlineMeta {
  name: string;
  iata: string;
  logoUrl?: string;
  minPrice: number;
  count: number;
}

type TimeSlotId = "morning" | "afternoon" | "evening";

const CABINS: { id: CabinClass; label: string }[] = [
  { id: "ECONOMY", label: "Economy" },
  { id: "PREMIUM_ECONOMY", label: "Premium" },
  { id: "BUSINESS", label: "Business" },
  { id: "FIRST", label: "First" },
];

const TIME_SLOTS: {
  id: TimeSlotId;
  label: string;
  sub: string;
  idleBandClass: string;
  activeBandClass: string;
  idleBadgeClass: string;
  activeCardClass: string;
  activeBadgeClass: string;
  activeCountClass: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}[] = [
  {
    id: "morning",
    label: "Morning",
    sub: "06:00 – 12:00",
    idleBandClass: "bg-[var(--status-hold-bg)]",
    activeBandClass: "bg-[var(--terracotta)]",
    idleBadgeClass: "bg-[var(--status-hold-bg)] border-[var(--terracotta)]/35 text-[var(--terracotta)]",
    activeCardClass: "bg-[var(--terracotta)] text-white border-[var(--terracotta)] rounded-none rounded-br-[14px]",
    activeBadgeClass: "bg-white/15 border-white/25 text-white rounded-br-[8px]",
    activeCountClass: "bg-white/20 text-white",
    Icon: SunriseIcon,
  },
  {
    id: "afternoon",
    label: "Afternoon",
    sub: "12:00 – 18:00",
    idleBandClass: "bg-[var(--cloud-blue)]",
    activeBandClass: "bg-[var(--sea-blue)]",
    idleBadgeClass: "bg-[var(--cloud-blue)]/45 border-[var(--sea-blue)]/50 text-[var(--ink)]",
    activeCardClass: "bg-[var(--sea-blue)] text-[var(--ink)] border-[var(--sea-blue)] rounded-none rounded-br-[14px]",
    activeBadgeClass: "bg-white/40 border-[var(--ink)]/15 text-[var(--ink)] rounded-br-[8px]",
    activeCountClass: "bg-white/50 text-[var(--ink)]",
    Icon: SunIcon,
  },
  {
    id: "evening",
    label: "Evening",
    sub: "18:00 – 24:00",
    idleBandClass: "bg-[var(--panel-gray)]",
    activeBandClass: "bg-[var(--midnight)]",
    idleBadgeClass: "bg-[var(--panel-gray)] border-[var(--rule)] text-[var(--midnight)]",
    activeCardClass: "bg-[var(--midnight)] text-white border-[var(--midnight)] rounded-none rounded-br-[14px]",
    activeBadgeClass: "bg-white/12 border-white/20 text-[var(--cloud-blue)] rounded-br-[8px]",
    activeCountClass: "bg-white/15 text-[var(--cloud-blue)]",
    Icon: MoonStarsIcon,
  },
];

function getTimeSlotForDeparture(departureTimeLocal: string): TimeSlotId {
  const hour = parseInt(departureTimeLocal.split(":")[0], 10);
  if (hour >= 6 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

function StopsFilterSection({
  directOnly,
  nonStopCount,
  onToggleDirectOnly,
}: {
  directOnly: boolean;
  nonStopCount: number;
  onToggleDirectOnly: (checked: boolean) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          Routing
        </span>
        <span className="text-[11px] font-medium text-[var(--muted)]">
          {nonStopCount} non-stop
        </span>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={directOnly}
        onClick={() => onToggleDirectOnly(!directOnly)}
        className={cn(
          "w-full text-left flex items-center justify-between gap-3 px-3.5 py-3 border transition-all duration-200 cursor-pointer select-none active:scale-[0.99]",
          directOnly
            ? "bg-[var(--ink)] text-white border-[var(--ink)] rounded-none rounded-br-[16px]"
            : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/40 rounded-none"
        )}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              "w-7 h-7 flex items-center justify-center flex-shrink-0 border transition-colors",
              directOnly
                ? "bg-white/10 border-white/15 text-white rounded-br-[8px]"
                : "bg-[var(--panel-gray)]/70 border-[var(--rule)] text-[var(--ink)]"
            )}
          >
            <AirplaneIcon className="w-3.5 h-3.5 rotate-45" />
          </span>
          <span className="min-w-0">
            <span className="text-[14px] font-bold block leading-tight">
              Direct flights only
            </span>
            <span
              className={cn(
                "text-[11px] block mt-0.5 leading-tight",
                directOnly ? "text-white/70" : "text-[var(--muted)]"
              )}
            >
              Non-stop departures
            </span>
          </span>
        </span>

        <span
          aria-hidden="true"
          className={cn(
            "w-10 h-5.5 p-0.5 rounded-full flex items-center flex-shrink-0 transition-colors duration-200",
            directOnly
              ? "bg-[var(--terracotta)] justify-end"
              : "bg-[var(--rule)] justify-start"
          )}
        >
          <m.span
            layout
            transition={{ type: "spring", stiffness: 540, damping: 34 }}
            className="w-4.5 h-4.5 rounded-full bg-white block"
          />
        </span>
      </button>
    </div>
  );
}

function AirlinesFilterSection({
  airlinesMeta,
  selectedAirlinesSet,
  priceBounds,
  onToggleAirline,
  sectionBorderClass,
}: {
  airlinesMeta: AirlineMeta[];
  selectedAirlinesSet: Set<string>;
  priceBounds: { min: number; max: number };
  onToggleAirline: (name: string) => void;
  sectionBorderClass: string;
}) {
  if (airlinesMeta.length === 0) return null;

  const span = Math.max(priceBounds.max - priceBounds.min, 1);

  return (
    <div className={sectionBorderClass}>
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          Airlines
        </span>
        <span className="text-[11px] font-medium text-[var(--muted)]">
          {airlinesMeta.length} {airlinesMeta.length === 1 ? "carrier" : "carriers"}
        </span>
      </div>

      <div className="space-y-2">
        {airlinesMeta.map((airline) => {
          const isSelected = selectedAirlinesSet.has(airline.name);
          const relativeFarePct =
            priceBounds.max > priceBounds.min && airline.minPrice > 0
              ? Math.round(28 + ((airline.minPrice - priceBounds.min) / span) * 72)
              : 100;

          return (
            <button
              key={airline.name}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggleAirline(airline.name)}
              className={cn(
                "w-full text-left px-3 py-2.5 border transition-all duration-200 cursor-pointer select-none active:scale-[0.99] group",
                isSelected
                  ? "bg-[var(--ink)] text-white border-[var(--ink)] rounded-none rounded-br-[16px]"
                  : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/35 rounded-none"
              )}
            >
              <div className="flex items-center justify-between gap-2.5">
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={cn(
                      "w-7 h-7 p-0.5 flex-shrink-0 flex items-center justify-center border bg-white",
                      isSelected ? "border-white/20" : "border-[var(--rule)]"
                    )}
                  >
                    <AirlineLogo
                      airlineName={airline.name}
                      iataCode={airline.iata}
                      logoUrl={airline.logoUrl}
                      className="w-full h-full"
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="text-[14px] font-bold block truncate leading-tight">
                      {airline.name}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] block mt-0.5 leading-none",
                        isSelected ? "text-white/65" : "text-[var(--muted)]"
                      )}
                    >
                      {airline.count} {airline.count === 1 ? "departure" : "departures"}
                    </span>
                  </span>
                </span>

                <span className="flex items-center gap-1.5 flex-shrink-0">
                  {airline.minPrice > 0 && (
                    <span
                      className={cn(
                        "text-xs font-bold tabular-nums",
                        isSelected ? "text-white" : "text-[var(--ink)]"
                      )}
                    >
                      {formatCurrency(airline.minPrice)}
                    </span>
                  )}
                  {isSelected && (
                    <CheckIcon className="w-4 h-4 text-[var(--terracotta)] flex-shrink-0" />
                  )}
                </span>
              </div>

              <div
                aria-hidden="true"
                className={cn(
                  "h-[2px] w-full mt-2.5 overflow-hidden",
                  isSelected ? "bg-white/15" : "bg-[var(--panel-gray)]"
                )}
              >
                <div
                  style={{ width: `${relativeFarePct}%` }}
                  className={cn(
                    "h-full transition-all duration-300",
                    isSelected
                      ? "bg-[var(--terracotta)]"
                      : "bg-[var(--ink)]/35 group-hover:bg-[var(--ink)]"
                  )}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CabinsFilterSection({
  selectedCabinsSet,
  cabinMeta,
  onToggleCabin,
  sectionBorderClass,
}: {
  selectedCabinsSet: Set<CabinClass>;
  cabinMeta: Record<CabinClass, { minPrice: number | null; count: number }>;
  onToggleCabin: (cabin: CabinClass) => void;
  sectionBorderClass: string;
}) {
  return (
    <div className={sectionBorderClass}>
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          Cabin class
        </span>
        {selectedCabinsSet.size > 0 && (
          <span className="text-[11px] font-semibold text-[var(--terracotta)]">
            {selectedCabinsSet.size} selected
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {CABINS.map((cabin) => {
          const isSelected = selectedCabinsSet.has(cabin.id);
          const meta = cabinMeta[cabin.id];
          const isAvailable = meta.count > 0;

          return (
            <button
              key={cabin.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggleCabin(cabin.id)}
              className={cn(
                "relative px-3 py-2.5 border text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98]",
                isSelected
                  ? "bg-[var(--ink)] text-white border-[var(--ink)] rounded-none rounded-br-[16px]"
                  : isAvailable
                    ? "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/35 rounded-none"
                    : "bg-[var(--panel-gray)]/30 text-[var(--muted)] border-[var(--rule)]/70 hover:border-[var(--ink)]/50 rounded-none"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[13px] font-bold leading-tight">{cabin.label}</span>
                {isSelected && (
                  <CheckIcon className="w-3.5 h-3.5 text-[var(--terracotta)] flex-shrink-0" />
                )}
              </div>
              <span
                className={cn(
                  "text-[11px] font-medium block mt-1 tabular-nums leading-none",
                  isSelected
                    ? "text-white/75"
                    : isAvailable
                      ? "text-[var(--muted)]"
                      : "text-[var(--muted)]/60"
                )}
              >
                {meta.minPrice !== null ? `from ${formatCurrency(meta.minPrice)}` : "No seats"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PriceFilterSection({
  priceBounds,
  activeMaxPrice,
  fareBuckets,
  onMaxPriceChange,
  sectionBorderClass,
  sliderId,
}: {
  priceBounds: { min: number; max: number };
  activeMaxPrice: number;
  fareBuckets: { upperPrice: number; heightPct: number; count: number }[];
  onMaxPriceChange: (val: number) => void;
  sectionBorderClass: string;
  sliderId: string;
}) {
  if (priceBounds.max <= priceBounds.min) return null;

  const span = priceBounds.max - priceBounds.min;
  const pct = Math.min(100, Math.max(0, ((activeMaxPrice - priceBounds.min) / span) * 100));
  const isConstrained = activeMaxPrice < priceBounds.max;

  return (
    <div className={sectionBorderClass}>
      <div className="flex items-baseline justify-between mb-3">
        <label
          htmlFor={sliderId}
          className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]"
        >
          Maximum fare
        </label>
        <span
          className={cn(
            "text-[20px] font-bold tracking-[-0.02em] tabular-nums leading-none transition-colors",
            isConstrained ? "text-[var(--terracotta)]" : "text-[var(--ink)]"
          )}
        >
          {formatCurrency(activeMaxPrice)}
        </span>
      </div>

      {/* Live Fare Distribution Micro-Bars */}
      <div
        aria-hidden="true"
        className="flex items-end gap-[3px] h-7 px-0.5 mb-1.5"
      >
        {fareBuckets.map((bucket, idx) => {
          const isInBudget = bucket.upperPrice <= activeMaxPrice + 0.001;
          return (
            <div
              key={idx}
              style={{ height: `${bucket.heightPct}%` }}
              className={cn(
                "flex-1 transition-colors duration-200",
                bucket.count === 0
                  ? "bg-[var(--panel-gray)]"
                  : isInBudget
                    ? isConstrained
                      ? "bg-[var(--terracotta)]"
                      : "bg-[var(--ink)]"
                    : "bg-[var(--rule)]"
              )}
            />
          );
        })}
      </div>

      {/* Custom Precision Track + Native Accessible Range Input */}
      <div className="relative h-6 flex items-center">
        <div className="w-full h-[3px] bg-[var(--rule)] relative overflow-hidden">
          <div
            style={{ width: `${pct}%` }}
            className={cn(
              "h-full transition-colors duration-200",
              isConstrained ? "bg-[var(--terracotta)]" : "bg-[var(--ink)]"
            )}
          />
        </div>

        <div
          aria-hidden="true"
          style={{ left: `calc(${pct}% - 9px)` }}
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full border-2 border-white ring-1 ring-[var(--ink)]/25 flex items-center justify-center transition-colors",
            isConstrained ? "bg-[var(--terracotta)]" : "bg-[var(--ink)]"
          )}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white block" />
        </div>

        <input
          id={sliderId}
          type="range"
          min={priceBounds.min}
          max={priceBounds.max}
          step={1}
          value={activeMaxPrice}
          onChange={(e) => onMaxPriceChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
        />
      </div>

      <div className="flex justify-between text-[11px] font-medium text-[var(--muted)] mt-1 tabular-nums">
        <span>{formatCurrency(priceBounds.min)}</span>
        <span>{formatCurrency(priceBounds.max)}</span>
      </div>
    </div>
  );
}

function TimesFilterSection({
  timeOfDaySet,
  timeSlotCounts,
  onToggleTimeSlot,
  sectionBorderClass,
}: {
  timeOfDaySet: Set<TimeSlotId>;
  timeSlotCounts: Record<TimeSlotId, number>;
  onToggleTimeSlot: (slot: TimeSlotId) => void;
  sectionBorderClass: string;
}) {
  return (
    <div className={sectionBorderClass}>
      <div className="flex items-baseline justify-between mb-2.5">
        <span className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          Departure window
        </span>
        {timeOfDaySet.size > 0 && (
          <span className="text-[11px] font-semibold text-[var(--terracotta)]">
            {timeOfDaySet.size} active
          </span>
        )}
      </div>

      {/* 3-Segment Daylight Timeline Strip */}
      <div aria-hidden="true" className="grid grid-cols-3 gap-1 mb-2.5">
        {TIME_SLOTS.map((slot) => {
          const isSelected = timeOfDaySet.has(slot.id);
          return (
            <div
              key={slot.id}
              className={cn(
                "h-1.5 transition-colors duration-200",
                isSelected ? slot.activeBandClass : slot.idleBandClass
              )}
            />
          );
        })}
      </div>

      <div className="space-y-1.5">
        {TIME_SLOTS.map((slot) => {
          const isSelected = timeOfDaySet.has(slot.id);
          const count = timeSlotCounts[slot.id];
          const SlotIcon = slot.Icon;

          return (
            <button
              key={slot.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggleTimeSlot(slot.id)}
              className={cn(
                "w-full text-left flex items-center justify-between gap-2.5 px-3 py-2 border transition-all duration-200 cursor-pointer select-none active:scale-[0.99]",
                isSelected
                  ? slot.activeCardClass
                  : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/35 rounded-none"
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className={cn(
                    "w-7 h-7 flex items-center justify-center flex-shrink-0 border transition-colors",
                    isSelected ? slot.activeBadgeClass : slot.idleBadgeClass
                  )}
                >
                  <SlotIcon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="text-[13px] font-bold block leading-tight">{slot.label}</span>
                  <span
                    className={cn(
                      "text-[11px] tabular-nums block mt-0.5 leading-none",
                      isSelected ? "text-white/80" : "text-[var(--muted)]"
                    )}
                  >
                    {slot.sub}
                  </span>
                </span>
              </span>

              <span
                className={cn(
                  "text-[11px] font-bold px-2 py-0.5 tabular-nums flex-shrink-0",
                  isSelected
                    ? slot.activeCountClass
                    : count > 0
                      ? "bg-[var(--panel-gray)] text-[var(--ink)]"
                      : "text-[var(--muted)]/60"
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface FlightFilterGroupsProps {
  flights: Flight[];
  filters: FilterState;
  onFilterChange: (newFilters: FilterState) => void;
  priceBounds: { min: number; max: number };
  variant: "sidebar" | "drawer";
}

export function FlightFilterGroups({
  flights,
  filters,
  onFilterChange,
  priceBounds,
  variant,
}: FlightFilterGroupsProps) {
  const isDrawer = variant === "drawer";

  const airlinesMeta = useMemo(() => {
    const map = new Map<string, AirlineMeta>();
    for (const flight of flights) {
      const key = flight.airlineName;
      const price = flight.cheapestPrice || 0;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name: flight.airlineName,
          iata: flight.airlineIata || flight.flightNumber.replace(/[^A-Za-z]/g, "").slice(0, 2),
          logoUrl: flight.airlineLogoUrl,
          minPrice: price,
          count: 1,
        });
      } else {
        existing.count += 1;
        if (!existing.logoUrl && flight.airlineLogoUrl) existing.logoUrl = flight.airlineLogoUrl;
        if (price > 0 && (existing.minPrice === 0 || price < existing.minPrice)) {
          existing.minPrice = price;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.minPrice - b.minPrice);
  }, [flights]);

  const cabinMeta = useMemo(() => {
    const stats: Record<CabinClass, { minPrice: number | null; count: number }> = {
      ECONOMY: { minPrice: null, count: 0 },
      PREMIUM_ECONOMY: { minPrice: null, count: 0 },
      BUSINESS: { minPrice: null, count: 0 },
      FIRST: { minPrice: null, count: 0 },
    };

    for (const flight of flights) {
      for (const cabin of flight.cabins) {
        if (cabin.availableSeats <= 0) continue;
        const entry = stats[cabin.cabinClass];
        if (!entry) continue;
        entry.count += 1;
        if (entry.minPrice === null || cabin.price < entry.minPrice) {
          entry.minPrice = cabin.price;
        }
      }
    }
    return stats;
  }, [flights]);

  const timeSlotCounts = useMemo(() => {
    const counts: Record<TimeSlotId, number> = { morning: 0, afternoon: 0, evening: 0 };
    for (const flight of flights) {
      counts[getTimeSlotForDeparture(flight.departureTimeLocal)] += 1;
    }
    return counts;
  }, [flights]);

  const fareBuckets = useMemo(() => {
    const bucketCount = 16;
    const span = Math.max(priceBounds.max - priceBounds.min, 1);
    const counts = new Array<number>(bucketCount).fill(0);

    for (const flight of flights) {
      const price = flight.cheapestPrice || priceBounds.min;
      const idx = Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor(((price - priceBounds.min) / span) * bucketCount))
      );
      counts[idx] += 1;
    }

    const maxCount = Math.max(...counts, 1);
    return counts.map((count, idx) => ({
      upperPrice: priceBounds.min + ((idx + 1) / bucketCount) * span,
      count,
      heightPct: count === 0 ? 18 : Math.round(38 + (count / maxCount) * 62),
    }));
  }, [flights, priceBounds]);

  const selectedAirlinesSet = useMemo(() => new Set(filters.selectedAirlines), [filters.selectedAirlines]);
  const selectedCabinsSet = useMemo(() => new Set(filters.selectedCabins), [filters.selectedCabins]);
  const timeOfDaySet = useMemo(() => new Set(filters.timeOfDay), [filters.timeOfDay]);

  const activeMaxPrice =
    filters.maxPrice !== null
      ? Math.min(Math.max(filters.maxPrice, priceBounds.min), priceBounds.max)
      : priceBounds.max;

  const toggleAirline = (name: string) => {
    const updated = selectedAirlinesSet.has(name)
      ? filters.selectedAirlines.filter((a) => a !== name)
      : [...filters.selectedAirlines, name];
    onFilterChange({ ...filters, selectedAirlines: updated });
  };

  const toggleCabin = (cabin: CabinClass) => {
    const updated = selectedCabinsSet.has(cabin)
      ? filters.selectedCabins.filter((c) => c !== cabin)
      : [...filters.selectedCabins, cabin];
    onFilterChange({ ...filters, selectedCabins: updated });
  };

  const toggleTimeSlot = (slot: TimeSlotId) => {
    const updated = timeOfDaySet.has(slot)
      ? filters.timeOfDay.filter((t) => t !== slot)
      : [...filters.timeOfDay, slot];
    onFilterChange({ ...filters, timeOfDay: updated });
  };

  const sectionBorderClass = isDrawer
    ? "pt-5 border-t border-[var(--rule)]"
    : "pt-4 border-t border-[var(--rule)]";
  const sliderId = isDrawer ? "drawer-max-price-slider" : "max-price-slider";

  return (
    <>
      <StopsFilterSection
        directOnly={filters.directOnly}
        nonStopCount={flights.length}
        onToggleDirectOnly={(directOnly) => onFilterChange({ ...filters, directOnly })}
      />

      <AirlinesFilterSection
        airlinesMeta={airlinesMeta}
        selectedAirlinesSet={selectedAirlinesSet}
        priceBounds={priceBounds}
        onToggleAirline={toggleAirline}
        sectionBorderClass={sectionBorderClass}
      />

      <CabinsFilterSection
        selectedCabinsSet={selectedCabinsSet}
        cabinMeta={cabinMeta}
        onToggleCabin={toggleCabin}
        sectionBorderClass={sectionBorderClass}
      />

      <PriceFilterSection
        priceBounds={priceBounds}
        activeMaxPrice={activeMaxPrice}
        fareBuckets={fareBuckets}
        onMaxPriceChange={(maxPrice) => onFilterChange({ ...filters, maxPrice })}
        sectionBorderClass={sectionBorderClass}
        sliderId={sliderId}
      />

      <TimesFilterSection
        timeOfDaySet={timeOfDaySet}
        timeSlotCounts={timeSlotCounts}
        onToggleTimeSlot={toggleTimeSlot}
        sectionBorderClass={sectionBorderClass}
      />
    </>
  );
}
