"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AirplaneIcon } from "@/components/ui/icons";
import { BackendCabinClass, FlightSeatMapResponse } from "@/types/flights";
import { cn } from "@/lib/utils";

export type SeatVisualState = "available" | "selected" | "other" | "occupied";

interface CabinMetrics {
  seatWidth: number;
  seatHeight: number;
  colGap: number;
  aisleWidth: number;
  rowGap: number;
  cabinPadX: number;
  wallThickness: number;
  seatBayWidth: number;
  fuselageWidth: number;
  tier: "first" | "business" | "economy";
}

function computeCabinMetrics(
  cabinClass: BackendCabinClass,
  columnsCount: number,
  aisleCount: number
): CabinMetrics {
  const isFirst = cabinClass === "First";
  const isBusiness = cabinClass === "Business";

  const seatWidth = isFirst ? 48 : isBusiness ? 46 : 38;
  const seatHeight = isFirst ? 46 : isBusiness ? 44 : 40;
  const colGap = isFirst ? 10 : isBusiness ? 8 : 6;
  const aisleWidth = isFirst ? 30 : isBusiness ? 40 : 34;
  const rowGap = isFirst ? 10 : isBusiness ? 9 : 7;
  const cabinPadX = isFirst ? 22 : isBusiness ? 26 : 16;
  const wallThickness = 12;

  const nonAisleGaps = Math.max(0, columnsCount - 1 - aisleCount);
  const seatBayWidth =
    columnsCount * seatWidth + nonAisleGaps * colGap + aisleCount * aisleWidth;
  const fuselageWidth = seatBayWidth + 2 * (cabinPadX + wallThickness);

  return {
    seatWidth,
    seatHeight,
    colGap,
    aisleWidth,
    rowGap,
    cabinPadX,
    wallThickness,
    seatBayWidth,
    fuselageWidth,
    tier: isFirst ? "first" : isBusiness ? "business" : "economy",
  };
}

/**
 * Contoured top-down aircraft seat silhouette (forward-facing toward cabin front).
 * Used both interactively inside the cabin deck and in miniature form in the legend.
 */
export function AircraftSeatGlyph({
  state,
  label,
  tier = "economy",
  compact = false,
}: {
  state: SeatVisualState;
  label?: string;
  tier?: "first" | "business" | "economy";
  compact?: boolean;
}) {
  const w = tier === "first" ? 48 : tier === "business" ? 46 : 38;
  const h = tier === "first" ? 46 : tier === "business" ? 44 : 40;
  const armW = tier === "first" ? 4.5 : 3.5;
  const armY = 7;
  const armH = h - 18;
  const panX = armW + 1.5;
  const panW = w - 2 * panX;
  const panH = h - 12.5;
  const backY = h - 11.5;
  const backH = 9.5;

  const palette =
    state === "selected"
      ? {
          panFill: "var(--ink)",
          panStroke: "var(--ink)",
          backFill: "var(--terracotta)",
          backStroke: "var(--ink)",
          armFill: "var(--ink)",
          armStroke: "var(--ink)",
          textFill: "#ffffff",
        }
      : state === "other"
      ? {
          panFill: "var(--status-hold-bg)",
          panStroke: "var(--terracotta)",
          backFill: "var(--terracotta)",
          backStroke: "var(--terracotta)",
          armFill: "#ebd2c8",
          armStroke: "var(--terracotta)",
          textFill: "var(--terracotta)",
        }
      : state === "occupied"
      ? {
          panFill: "var(--panel-gray)",
          panStroke: "#d8d8dc",
          backFill: "#e3e3e7",
          backStroke: "#d0d0d5",
          armFill: "#e8e8ec",
          armStroke: "#d4d4d9",
          textFill: "var(--muted)",
        }
      : {
          panFill: "#ffffff",
          panStroke: "var(--rule)",
          backFill: "#f2f4f7",
          backStroke: "var(--rule)",
          armFill: "#f7f7f9",
          armStroke: "var(--rule)",
          textFill: "var(--ink)",
        };

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={cn(
        "block select-none overflow-visible",
        compact ? "w-5 h-5" : "w-full h-full"
      )}
      aria-hidden="true"
    >
      {/* First-class privacy suite cradle */}
      {tier === "first" && !compact && (
        <path
          d={`M 2 ${h - 14} L 2 ${h - 4} Q 2 ${h - 0.8} 6 ${h - 0.8} L ${w - 6} ${h - 0.8} Q ${w - 2} ${h - 0.8} ${w - 2} ${h - 4} L ${w - 2} ${h - 14}`}
          fill="none"
          stroke={state === "selected" ? "var(--ink)" : "var(--rule)"}
          strokeWidth="1.15"
          strokeOpacity={state === "occupied" ? 0.45 : 0.9}
        />
      )}

      {/* Left & right armrests */}
      <rect
        x={1.25}
        y={armY}
        width={armW}
        height={armH}
        rx={armW / 2}
        fill={palette.armFill}
        stroke={palette.armStroke}
        strokeWidth={compact ? 1.5 : 1.1}
        className={
          state === "available"
            ? "transition-colors duration-150 group-hover/seat:stroke-[var(--ink)] group-hover/seat:fill-[#eef3f8]"
            : "transition-colors duration-150"
        }
      />
      <rect
        x={w - armW - 1.25}
        y={armY}
        width={armW}
        height={armH}
        rx={armW / 2}
        fill={palette.armFill}
        stroke={palette.armStroke}
        strokeWidth={compact ? 1.5 : 1.1}
        className={
          state === "available"
            ? "transition-colors duration-150 group-hover/seat:stroke-[var(--ink)] group-hover/seat:fill-[#eef3f8]"
            : "transition-colors duration-150"
        }
      />

      {/* Seat cushion pan */}
      <rect
        x={panX}
        y={2.5}
        width={panW}
        height={panH}
        rx={4.5}
        fill={palette.panFill}
        stroke={palette.panStroke}
        strokeWidth={compact ? 1.6 : 1.2}
        className={
          state === "available"
            ? "transition-colors duration-150 group-hover/seat:stroke-[var(--ink)] group-hover/seat:fill-[#f9fbfd]"
            : "transition-colors duration-150"
        }
      />

      {/* Contoured rear backrest & headrest bolster */}
      <rect
        x={panX - 1.5}
        y={backY}
        width={panW + 3}
        height={backH}
        rx={4}
        fill={palette.backFill}
        stroke={palette.backStroke}
        strokeWidth={compact ? 1.5 : 1.15}
        className={
          state === "available"
            ? "transition-colors duration-150 group-hover/seat:stroke-[var(--ink)] group-hover/seat:fill-[var(--cloud-blue)]"
            : "transition-colors duration-150"
        }
      />

      {/* Subtle headrest stitch detail */}
      {!compact && (
        <line
          x1={panX + 4}
          y1={backY + backH / 2}
          x2={w - panX - 4}
          y2={backY + backH / 2}
          stroke={state === "selected" || state === "other" ? "#ffffff" : "var(--ink)"}
          strokeOpacity={state === "selected" ? 0.45 : state === "other" ? 0.5 : 0.14}
          strokeWidth="1"
          strokeLinecap="round"
        />
      )}

      {/* Center mark: crisp X for occupied, seat code for interactive states */}
      {!compact && state === "occupied" && (
        <g
          stroke="var(--muted)"
          strokeOpacity="0.55"
          strokeWidth="1.25"
          strokeLinecap="round"
        >
          <line
            x1={w / 2 - 4}
            y1={panH / 2 - 1.5}
            x2={w / 2 + 4}
            y2={panH / 2 + 6.5}
          />
          <line
            x1={w / 2 + 4}
            y1={panH / 2 - 1.5}
            x2={w / 2 - 4}
            y2={panH / 2 + 6.5}
          />
        </g>
      )}

      {!compact && state !== "occupied" && label && (
        <text
          x={w / 2}
          y={panH / 2 + 5.5}
          textAnchor="middle"
          fill={palette.textFill}
          fontSize={tier === "economy" ? "9.5" : "10.5"}
          fontWeight="700"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {label}
        </text>
      )}
    </svg>
  );
}

/**
 * Clean architectural forward bulkhead cutaway cap for a cabin section.
 * Establishes cabin orientation and fuselage wall structure without cartoonish full-aircraft chrome.
 */
function CabinForwardBulkhead({
  fuselageWidth,
  wallThickness,
  cabinClass,
}: {
  fuselageWidth: number;
  wallThickness: number;
  cabinClass: BackendCabinClass;
}) {
  const w = fuselageWidth;
  const h = 58;
  const wt = wallThickness;
  const shoulder = 32;

  const outerArch = [
    `M 0.75 ${h}`,
    `L 0.75 ${shoulder}`,
    `C 0.75 11 22 1 50 1`,
    `L ${w - 50} 1`,
    `C ${w - 22} 1 ${w - 0.75} 11 ${w - 0.75} ${shoulder}`,
    `L ${w - 0.75} ${h}`,
  ].join(" ");

  const outerFill = `${outerArch} Z`;

  const innerArch = [
    `M ${wt} ${h}`,
    `L ${wt} ${shoulder + 1}`,
    `C ${wt} 19 28 11 52 11`,
    `L ${w - 52} 11`,
    `C ${w - 28} 11 ${w - wt} 19 ${w - wt} ${shoulder + 1}`,
    `L ${w - wt} ${h}`,
  ].join(" ");

  const innerFill = `${innerArch} Z`;

  return (
    <div className="relative" style={{ width: w, height: h }}>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className="block select-none"
        aria-hidden="true"
      >
        {/* Outer fuselage skin */}
        <path d={outerFill} fill="#f4f6f8" />

        {/* Inner cabin ceiling / bulkhead */}
        <path d={innerFill} fill="#ffffff" />

        {/* Subtle recessed exit door notches flush within the fuselage wall */}
        <rect
          x={3.25}
          y={shoulder + 4}
          width={4.5}
          height={14}
          rx={2}
          fill="#ffffff"
          stroke="var(--ink)"
          strokeOpacity="0.32"
          strokeWidth="0.9"
        />
        <rect
          x={w - 7.75}
          y={shoulder + 4}
          width={4.5}
          height={14}
          rx={2}
          fill="#ffffff"
          stroke="var(--ink)"
          strokeOpacity="0.32"
          strokeWidth="0.9"
        />

        {/* Forward bulkhead partition hairline */}
        <line
          x1={wt + 12}
          y1={h - 0.5}
          x2={w - wt - 12}
          y2={h - 0.5}
          stroke="var(--rule)"
          strokeWidth="1"
          strokeOpacity="0.65"
        />

        {/* Inner cabin wall hairline */}
        <path d={innerArch} fill="none" stroke="var(--rule)" strokeWidth="1" />

        {/* Outer fuselage hull contour */}
        <path
          d={outerArch}
          fill="none"
          stroke="var(--ink)"
          strokeOpacity="0.3"
          strokeWidth="1.5"
        />
      </svg>

      {/* Clean forward cabin orientation label */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.11em] text-[var(--muted)]">
        <AirplaneIcon className="w-3.5 h-3.5 text-[var(--ink)]/70" />
        <span>Front · {cabinClass} cabin</span>
      </div>
    </div>
  );
}

/**
 * Clean architectural aft bulkhead cap closing the cabin cutaway neatly.
 */
function CabinAftBulkhead({
  fuselageWidth,
  wallThickness,
}: {
  fuselageWidth: number;
  wallThickness: number;
}) {
  const w = fuselageWidth;
  const h = 30;
  const wt = wallThickness;

  const outerCap = [
    `M 0.75 0`,
    `L 0.75 8`,
    `C 0.75 21 16 ${h - 1} 36 ${h - 1}`,
    `L ${w - 36} ${h - 1}`,
    `C ${w - 16} ${h - 1} ${w - 0.75} 21 ${w - 0.75} 8`,
    `L ${w - 0.75} 0`,
  ].join(" ");

  const innerCap = [
    `M ${wt} 0`,
    `L ${wt} 7`,
    `C ${wt} 15 21 ${h - 10} 38 ${h - 10}`,
    `L ${w - 38} ${h - 10}`,
    `C ${w - 21} ${h - 10} ${w - wt} 15 ${w - wt} 7`,
    `L ${w - wt} 0`,
  ].join(" ");

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="block select-none"
      aria-hidden="true"
    >
      <path d={`${outerCap} Z`} fill="#f4f6f8" />
      <path d={`${innerCap} Z`} fill="#ffffff" />
      <path d={innerCap} fill="none" stroke="var(--rule)" strokeWidth="1" />
      <path
        d={outerCap}
        fill="none"
        stroke="var(--ink)"
        strokeOpacity="0.3"
        strokeWidth="1.5"
      />
    </svg>
  );
}

interface AircraftCabinDeckProps {
  seatMap: FlightSeatMapResponse;
  activePassengerIdx: number;
  initiallyOwned: Set<string>;
  seatOwnerByCode: Map<string, number>;
  disabled: boolean;
  mode: "checkout" | "modal";
  onSeatClick: (seatNumber: string, occupiedByOthers: boolean) => void;
}

export function AircraftCabinDeck({
  seatMap,
  activePassengerIdx,
  initiallyOwned,
  seatOwnerByCode,
  disabled,
  mode,
  onSeatClick,
}: AircraftCabinDeckProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollIndicators, setScrollIndicators] = useState({
    top: false,
    bottom: false,
  });

  const metrics = useMemo(
    () =>
      computeCabinMetrics(
        seatMap.cabinClass,
        seatMap.columns.length,
        seatMap.aisleAfterIndices.length
      ),
    [seatMap.cabinClass, seatMap.columns.length, seatMap.aisleAfterIndices.length]
  );

  const rowNumberAisleIdx = seatMap.aisleAfterIndices[0] ?? -1;
  const stickyHeaderHeight = 34;

  const updateScrollIndicators = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    setScrollIndicators({
      top: el.scrollTop > 8,
      bottom: maxScroll > 8 && el.scrollTop < maxScroll - 8,
    });
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = 0;
    updateScrollIndicators();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateScrollIndicators);
    observer.observe(el);
    return () => observer.disconnect();
  }, [seatMap.flightId, seatMap.cabinClass, seatMap.rows.length, updateScrollIndicators]);

  return (
    <div className="relative border border-[var(--rule)] bg-[#f8f9fb]">
      {/* Native wheel-scrollable cabin viewport isolated from Lenis smooth scroll */}
      <div
        ref={scrollContainerRef}
        data-lenis-prevent
        data-lenis-prevent-wheel
        onScroll={updateScrollIndicators}
        className={cn(
          "overflow-y-auto overflow-x-auto overscroll-contain px-3 sm:px-6 pt-0 pb-5",
          mode === "checkout" ? "max-h-[460px]" : "max-h-[380px]"
        )}
      >
        <div className="w-full flex justify-center">
          <div
            className="flex flex-col items-center"
            style={{ width: metrics.fuselageWidth }}
          >
            {/* Top breathing room inside scrollable content so sticky bar locks flush at top:0 */}
            <div className="h-5 flex-shrink-0" aria-hidden="true" />

            {/* Forward Cabin Bulkhead Cap */}
            <CabinForwardBulkhead
              fuselageWidth={metrics.fuselageWidth}
              wallThickness={metrics.wallThickness}
              cabinClass={seatMap.cabinClass}
            />

            {/* Main Fuselage Cabin Shell */}
            <div
              className="relative bg-white border-x-[1.5px] border-[var(--ink)]/30"
              style={{ width: metrics.fuselageWidth }}
            >
              {/* Flush Sticky Column Letters Bar (pins cleanly at top-0 with zero seat peek) */}
              <div
                className={cn(
                  "sticky top-0 z-20 flex items-stretch bg-white border-b border-[var(--rule)] transition-shadow duration-150",
                  scrollIndicators.top && "shadow-[0_4px_12px_-6px_rgba(0,13,16,0.14)]"
                )}
                style={{ height: stickyHeaderHeight }}
              >
                <div
                  aria-hidden="true"
                  className="flex-shrink-0 bg-[#f4f6f8] border-r border-[var(--rule)]"
                  style={{ width: metrics.wallThickness - 1 }}
                />

                <div
                  className="flex-1 flex items-center justify-center"
                  style={{ paddingInline: metrics.cabinPadX }}
                >
                  {seatMap.columns.map((col, colIdx) => {
                    const hasAisleAfter = seatMap.aisleAfterIndices.includes(colIdx);
                    const isLastCol = colIdx === seatMap.columns.length - 1;
                    return (
                      <div key={col} className="flex items-center">
                        <span
                          className="text-center text-[11px] font-bold text-[var(--muted)] tracking-wide"
                          style={{ width: metrics.seatWidth }}
                        >
                          {col}
                        </span>
                        {hasAisleAfter ? (
                          <span
                            className="inline-flex items-center justify-center text-[9px] font-semibold uppercase tracking-wider text-[var(--muted)]/75"
                            style={{ width: metrics.aisleWidth }}
                          >
                            {colIdx === rowNumberAisleIdx ? "Row" : ""}
                          </span>
                        ) : !isLastCol ? (
                          <span
                            aria-hidden="true"
                            style={{ width: metrics.colGap }}
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <div
                  aria-hidden="true"
                  className="flex-shrink-0 bg-[#f4f6f8] border-l border-[var(--rule)]"
                  style={{ width: metrics.wallThickness - 1 }}
                />
              </div>

              {/* Seat rows deck with fuselage cabin windows aligned to every row */}
              <div className="relative flex items-stretch">
                {/* Left structural fuselage wall & oval cabin windows */}
                <div
                  aria-hidden="true"
                  className="flex-shrink-0 bg-[#f4f6f8] border-r border-[var(--rule)] flex flex-col items-center py-3.5"
                  style={{
                    width: metrics.wallThickness - 1,
                    gap: metrics.rowGap,
                  }}
                >
                  {seatMap.rows.map((row) => (
                    <div
                      key={`win-l-${row.rowNumber}`}
                      className="flex items-center justify-center"
                      style={{ height: metrics.seatHeight }}
                    >
                      <span className="w-[4px] h-[14px] rounded-full bg-[var(--cloud-blue)] border border-[var(--sea-blue)]/80 block" />
                    </div>
                  ))}
                </div>

                {/* Interactive Cabin Floor & Seat Rows */}
                <div
                  role="grid"
                  aria-label={`${seatMap.cabinClass} seat map`}
                  className="flex-1 flex flex-col py-3.5 bg-white"
                  style={{
                    paddingInline: metrics.cabinPadX,
                    gap: metrics.rowGap,
                  }}
                >
                  {seatMap.rows.map((row) => (
                    <div
                      key={row.rowNumber}
                      role="row"
                      className="flex items-center"
                      style={{ height: metrics.seatHeight }}
                    >
                      {seatMap.columns.map((col, colIdx) => {
                        const cell = row.seats.find((s) => s.column === col);
                        const hasAisleAfter =
                          seatMap.aisleAfterIndices.includes(colIdx);
                        const isLastCol = colIdx === seatMap.columns.length - 1;

                        return (
                          <div
                            key={`${row.rowNumber}-${col}`}
                            role="gridcell"
                            className="flex items-center"
                          >
                            {cell ? (
                              (() => {
                                const occupiedByOthers =
                                  cell.occupied &&
                                  !initiallyOwned.has(cell.seatNumber);
                                const holderIdx = seatOwnerByCode.get(
                                  cell.seatNumber
                                );
                                const isActiveSelection =
                                  holderIdx === activePassengerIdx;
                                const isOtherTravelerSelection =
                                  holderIdx !== undefined &&
                                  holderIdx !== activePassengerIdx;

                                const visualState: SeatVisualState =
                                  occupiedByOthers
                                    ? "occupied"
                                    : isActiveSelection
                                    ? "selected"
                                    : isOtherTravelerSelection
                                    ? "other"
                                    : "available";

                                const stateLabel = occupiedByOthers
                                  ? "occupied"
                                  : isActiveSelection
                                  ? "selected"
                                  : isOtherTravelerSelection
                                  ? "assigned to another traveler in your party"
                                  : "available";

                                return (
                                  <button
                                    type="button"
                                    disabled={disabled || occupiedByOthers}
                                    aria-pressed={isActiveSelection}
                                    aria-label={`Seat ${cell.seatNumber}, ${cell.position}, ${stateLabel}`}
                                    title={`Seat ${cell.seatNumber} · ${cell.position[0].toUpperCase()}${cell.position.slice(1)} · ${
                                      occupiedByOthers
                                        ? "Occupied"
                                        : isActiveSelection
                                        ? "Selected"
                                        : isOtherTravelerSelection
                                        ? "Assigned to other traveler"
                                        : "Available"
                                    }`}
                                    onClick={() =>
                                      onSeatClick(
                                        cell.seatNumber,
                                        occupiedByOthers
                                      )
                                    }
                                    style={{
                                      width: metrics.seatWidth,
                                      height: metrics.seatHeight,
                                    }}
                                    className={cn(
                                      "group/seat relative block p-0 border-0 bg-transparent transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] rounded-[4px]",
                                      occupiedByOthers
                                        ? "cursor-not-allowed"
                                        : "cursor-pointer hover:-translate-y-[1px] active:translate-y-0"
                                    )}
                                  >
                                    <AircraftSeatGlyph
                                      state={visualState}
                                      label={cell.seatNumber}
                                      tier={metrics.tier}
                                    />
                                  </button>
                                );
                              })()
                            ) : (
                              <span
                                style={{
                                  width: metrics.seatWidth,
                                  height: metrics.seatHeight,
                                }}
                                className="inline-block"
                                aria-hidden="true"
                              />
                            )}

                            {hasAisleAfter ? (
                              <div
                                className="relative flex items-center justify-center h-full"
                                style={{ width: metrics.aisleWidth }}
                              >
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-[var(--rule)]/45"
                                />
                                {colIdx === rowNumberAisleIdx && (
                                  <span className="relative z-10 px-1 bg-white text-[10.5px] font-bold text-[var(--muted)] tabular-nums">
                                    {row.rowNumber}
                                  </span>
                                )}
                              </div>
                            ) : !isLastCol ? (
                              <span
                                aria-hidden="true"
                                style={{ width: metrics.colGap }}
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>

                {/* Right structural fuselage wall & oval cabin windows */}
                <div
                  aria-hidden="true"
                  className="flex-shrink-0 bg-[#f4f6f8] border-l border-[var(--rule)] flex flex-col items-center py-3.5"
                  style={{
                    width: metrics.wallThickness - 1,
                    gap: metrics.rowGap,
                  }}
                >
                  {seatMap.rows.map((row) => (
                    <div
                      key={`win-r-${row.rowNumber}`}
                      className="flex items-center justify-center"
                      style={{ height: metrics.seatHeight }}
                    >
                      <span className="w-[4px] h-[14px] rounded-full bg-[var(--cloud-blue)] border border-[var(--sea-blue)]/80 block" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Clean Aft Bulkhead Closure */}
            <CabinAftBulkhead
              fuselageWidth={metrics.fuselageWidth}
              wallThickness={metrics.wallThickness}
            />
          </div>
        </div>
      </div>

      {/* Subtle bottom scroll fade cue when additional rows lie below */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-10 z-30 bg-gradient-to-t from-[#f8f9fb] via-[#f8f9fb]/75 to-transparent transition-opacity duration-200",
          scrollIndicators.bottom ? "opacity-100" : "opacity-0"
        )}
      />
    </div>
  );
}
