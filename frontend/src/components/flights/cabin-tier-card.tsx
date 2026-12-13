"use client";

import { m } from "motion/react";
import { LuggageIcon, CheckIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { CabinClass, CabinInventory } from "@/types/flights";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/components/providers/currency-provider";

interface CabinTierCardProps {
  cabin: CabinInventory;
  label: string;
  isSelected: boolean;
  onSelect: () => void;
}

/**
 * Parametric plan-view cabin schematic (tactile-vector-craft):
 * Layer 1: ground/shell datum, Layer 2: seat/suite silhouettes,
 * Layer 3: internal partitions, Layer 4: single terracotta accent (First Class).
 */
function CabinBlueprintSchematic({
  cabinClass,
  isSelected,
}: {
  cabinClass: CabinClass;
  isSelected: boolean;
}) {
  const strokePrimary = isSelected ? "#ffffff" : "#000d10";
  const accentColor = "#bc7155";

  if (cabinClass === "PREMIUM_ECONOMY") {
    const seats = [0, 1].map((i) => 11 + i * 24);
    return (
      <svg
        viewBox="0 0 64 26"
        aria-hidden="true"
        className="w-16 h-[26px] flex-shrink-0"
      >
        <line
          x1="4"
          y1="22"
          x2="60"
          y2="22"
          stroke={strokePrimary}
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        {seats.map((x) => (
          <g key={x}>
            <rect
              x={x}
              y="5"
              width="18"
              height="14"
              rx="2"
              fill="none"
              stroke={strokePrimary}
              strokeWidth="1.25"
            />
            <line
              x1={x + 2}
              y1="9"
              x2={x + 16}
              y2="9"
              stroke={strokePrimary}
              strokeOpacity="0.45"
              strokeWidth="0.9"
            />
            <line
              x1={x + 3}
              y1="20.5"
              x2={x + 15}
              y2="20.5"
              stroke={strokePrimary}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
          </g>
        ))}
      </svg>
    );
  }

  if (cabinClass === "BUSINESS") {
    return (
      <svg
        viewBox="0 0 64 26"
        aria-hidden="true"
        className="w-16 h-[26px] flex-shrink-0"
      >
        {/* Layer 1: Pod privacy perimeter */}
        <rect
          x="10"
          y="4"
          width="44"
          height="18"
          rx="2.5"
          fill="none"
          stroke={strokePrimary}
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        {/* Layer 2: Lie-flat lounge silhouette */}
        <rect
          x="14"
          y="7"
          width="28"
          height="12"
          rx="1.5"
          fill="none"
          stroke={strokePrimary}
          strokeWidth="1.25"
        />
        {/* Layer 3: Headrest partition & angled console */}
        <line
          x1="20"
          y1="7"
          x2="20"
          y2="19"
          stroke={strokePrimary}
          strokeOpacity="0.45"
          strokeWidth="0.9"
        />
        <line
          x1="44"
          y1="7"
          x2="50"
          y2="19"
          stroke={strokePrimary}
          strokeOpacity="0.6"
          strokeWidth="1"
        />
      </svg>
    );
  }

  if (cabinClass === "FIRST") {
    return (
      <svg
        viewBox="0 0 64 26"
        aria-hidden="true"
        className="w-16 h-[26px] flex-shrink-0"
      >
        {/* Layer 1: Full-width private suite enclosure */}
        <rect
          x="6"
          y="3.5"
          width="52"
          height="19"
          rx="2.5"
          fill="none"
          stroke={strokePrimary}
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        {/* Layer 2: Wide suite berth */}
        <rect
          x="10"
          y="6.5"
          width="33"
          height="13"
          rx="1.5"
          fill="none"
          stroke={strokePrimary}
          strokeWidth="1.25"
        />
        {/* Layer 3: Side console & pillow partition */}
        <rect
          x="46"
          y="6.5"
          width="8"
          height="13"
          rx="1"
          fill="none"
          stroke={strokePrimary}
          strokeOpacity="0.5"
          strokeWidth="0.9"
        />
        <line
          x1="16"
          y1="6.5"
          x2="16"
          y2="19.5"
          stroke={strokePrimary}
          strokeOpacity="0.4"
          strokeWidth="0.9"
        />
        {/* Layer 4: Single restrained terracotta suite accent */}
        <line
          x1="6"
          y1="7"
          x2="6"
          y2="19"
          stroke={accentColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // ECONOMY: 3-abreast compact seat row computed from datum (x=10, step=16)
  const ecoSeats = [0, 1, 2].map((i) => 10 + i * 16);
  return (
    <svg
      viewBox="0 0 64 26"
      aria-hidden="true"
      className="w-16 h-[26px] flex-shrink-0"
    >
      <line
        x1="4"
        y1="22"
        x2="60"
        y2="22"
        stroke={strokePrimary}
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      {ecoSeats.map((x) => (
        <g key={x}>
          <rect
            x={x}
            y="6"
            width="12"
            height="13"
            rx="1.5"
            fill="none"
            stroke={strokePrimary}
            strokeWidth="1.25"
          />
          <line
            x1={x + 2}
            y1="9.5"
            x2={x + 10}
            y2="9.5"
            stroke={strokePrimary}
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
        </g>
      ))}
    </svg>
  );
}

export function CabinTierCard({
  cabin,
  label,
  isSelected,
  onSelect,
}: CabinTierCardProps) {
  const { formatPrice } = useCurrency();
  const isSoldOut = cabin.availableSeats <= 0;
  const isLowStock = cabin.availableSeats > 0 && cabin.availableSeats <= 3;

  return (
    <button
      type="button"
      disabled={isSoldOut}
      onClick={onSelect}
      aria-pressed={isSelected}
      className={cn(
        "p-3.5 sm:p-4 border text-left flex flex-col justify-between cursor-pointer min-h-[116px] tabular-nums",
        TACTILE_BUTTON,
        isSelected
          ? "bg-[var(--ink)] border-[var(--ink)] text-white rounded-none rounded-br-[22px]"
          : "bg-white border-[var(--rule)] text-[var(--ink)] hover:border-[var(--ink)] rounded-none",
        isSoldOut && "opacity-40 cursor-not-allowed bg-[var(--panel-gray)]"
      )}
    >
      {/* Top Row: Schematic + Selected Check */}
      <div className="flex items-start justify-between gap-2 w-full">
        <CabinBlueprintSchematic
          cabinClass={cabin.cabinClass}
          isSelected={isSelected}
        />

        {isSelected && (
          <m.span
            initial={{ scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 20 }}
            className="w-5 h-5 rounded-full bg-white text-[var(--ink)] flex items-center justify-center flex-shrink-0"
          >
            <CheckIcon className="w-3 h-3" />
          </m.span>
        )}
      </div>

      {/* Middle: Tier Title & Baggage */}
      <div className="mt-3 w-full">
        <div
          className={cn(
            "text-[13px] sm:text-[14px] leading-snug truncate",
            cabin.cabinClass === "FIRST" ? "font-extrabold" : "font-bold"
          )}
        >
          {label}
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 mt-1 text-[11px] sm:text-xs",
            isSelected ? "text-white/75" : "text-[var(--muted)]"
          )}
        >
          <LuggageIcon className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{cabin.baggageAllowanceKg} kg</span>
        </div>
      </div>

      {/* Bottom Rule: Fare & Scarcity */}
      <div
        className={cn(
          "mt-3 pt-2.5 border-t flex items-baseline justify-between gap-1.5 w-full",
          isSelected ? "border-white/15" : "border-[var(--rule)]"
        )}
      >
        <span className="text-[16px] sm:text-[18px] font-bold leading-none">
          {formatPrice(cabin.price)}
        </span>

        {isLowStock && (
          <span
            className={cn(
              "text-[10px] sm:text-[11px] font-semibold px-1.5 py-0.5 border flex-shrink-0",
              isSelected
                ? "text-white border-white/30 bg-white/10"
                : "text-[var(--status-alert)] bg-[var(--status-alert-bg)] border-[var(--status-alert)]"
            )}
          >
            {cabin.availableSeats} left
          </span>
        )}
      </div>
    </button>
  );
}
