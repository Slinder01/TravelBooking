"use client";

import { useId, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { KINETIC_EASE } from "@/components/ui/micro-interactions";
import { cn } from "@/lib/utils";

interface BaseSliderProps {
  id?: string;
  min: number;
  max: number;
  step?: number;
  shiftStep?: number;
  disabled?: boolean;
  /** Highlights active bar & thumb in Voya terracotta when actively filtering/constrained. */
  constrained?: boolean;
  /** Optional custom formatter for floating drag pill, aria-valuetext, and ticks/endpoints. */
  formatValue?: (value: number) => string;
  /** Show live dark pill tooltip while dragging or keyboard-focusing a thumb. */
  showTooltip?: boolean;
  /** Optional hairline scale tick values below the track (e.g. [0, 25, 50, 75, 100]). */
  ticks?: number[];
  /** Show formatted min and max labels under the track ends. */
  showEndpoints?: boolean;
  className?: string;
}

export interface SingleEditorialSliderProps extends BaseSliderProps {
  mode?: "single";
  value: number;
  onChange: (value: number) => void;
  ariaLabel?: string;
}

export interface RangeEditorialSliderProps extends BaseSliderProps {
  mode: "range";
  value: [number, number];
  onChange: (value: [number, number]) => void;
  minGap?: number;
  ariaLabels?: [string, string];
}

export type EditorialSliderProps =
  | SingleEditorialSliderProps
  | RangeEditorialSliderProps;

function getStepPrecision(step: number): number {
  const s = String(step);
  const idx = s.indexOf(".");
  return idx === -1 ? 0 : s.length - idx - 1;
}

function quantize(val: number, min: number, max: number, step: number): number {
  if (max <= min) return min;
  const clamped = Math.min(max, Math.max(min, val));
  const steps = Math.round((clamped - min) / step);
  const snapped = Math.min(max, Math.max(min, min + steps * step));
  const precision = getStepPrecision(step);
  const factor = Math.pow(10, precision);
  return Math.round(snapped * factor) / factor;
}

function toPercent(val: number, min: number, max: number): number {
  if (max <= min) return 0;
  return Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100));
}

/**
 * Shared Voya Swiss-editorial precision slider supporting single-value and true dual-thumb range.
 * Uses setPointerCapture for 1:1 lag-free 60fps dragging, touch-action: none (Lenis-safe),
 * floating live value pill while dragging/focused, and full WAI-ARIA slider keyboard navigation.
 */
export function EditorialSlider(props: EditorialSliderProps) {
  const {
    id,
    min,
    max,
    step = 1,
    shiftStep,
    disabled = false,
    constrained,
    formatValue = (v) => String(v),
    showTooltip = true,
    ticks,
    showEndpoints = false,
    className,
  } = props;

  const autoId = useId();
  const baseId = id || autoId;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([
    null,
    null,
  ]);

  const [draggingThumb, setDraggingThumb] = useState<0 | 1 | null>(null);
  const [focusedThumb, setFocusedThumb] = useState<0 | 1 | null>(null);
  const [lastActiveThumb, setLastActiveThumb] = useState<0 | 1>(0);

  const isRange = props.mode === "range";
  const minGap = isRange ? (props.minGap ?? 0) : 0;
  const effectiveShiftStep = shiftStep ?? step * 10;

  const lowVal = isRange
    ? quantize(props.value[0], min, max, step)
    : quantize(props.value, min, max, step);
  const highVal = isRange
    ? quantize(Math.max(props.value[1], lowVal + minGap), min, max, step)
    : lowVal;

  const lowPct = toPercent(lowVal, min, max);
  const highPct = toPercent(highVal, min, max);

  const isConstrained =
    constrained ?? (isRange ? lowVal > min || highVal < max : false);

  const emitThumbValue = (thumbIndex: 0 | 1, rawValue: number) => {
    const snapped = quantize(rawValue, min, max, step);
    if (props.mode === "range") {
      if (thumbIndex === 0) {
        const nextLow = Math.min(snapped, highVal - minGap);
        const bounded = quantize(nextLow, min, max, step);
        if (bounded !== lowVal) props.onChange([bounded, highVal]);
      } else {
        const nextHigh = Math.max(snapped, lowVal + minGap);
        const bounded = quantize(nextHigh, min, max, step);
        if (bounded !== highVal) props.onChange([lowVal, bounded]);
      }
    } else if (snapped !== lowVal) {
      props.onChange(snapped);
    }
  };

  const valueFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el || max <= min) return min;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return min;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return min + ratio * (max - min);
  };

  const pickNearestThumb = (rawVal: number): 0 | 1 => {
    if (!isRange) return 0;
    const distLow = Math.abs(rawVal - lowVal);
    const distHigh = Math.abs(rawVal - highVal);
    if (distLow === distHigh) {
      return rawVal < lowVal ? 0 : 1;
    }
    return distLow < distHigh ? 0 : 1;
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    const rawVal = valueFromClientX(e.clientX);
    const thumb = pickNearestThumb(rawVal);
    setDraggingThumb(thumb);
    setLastActiveThumb(thumb);
    e.currentTarget.setPointerCapture(e.pointerId);
    emitThumbValue(thumb, rawVal);
    thumbRefs.current[thumb]?.focus({ preventScroll: true });
  };

  const handleThumbPointerDown = (
    thumb: 0 | 1,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setDraggingThumb(thumb);
    setLastActiveThumb(thumb);
    trackRef.current?.setPointerCapture(e.pointerId);
    thumbRefs.current[thumb]?.focus({ preventScroll: true });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingThumb === null || disabled) return;
    const rawVal = valueFromClientX(e.clientX);
    emitThumbValue(draggingThumb, rawVal);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingThumb === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingThumb(null);
  };

  const handleThumbKeyDown = (
    thumb: 0 | 1,
    e: React.KeyboardEvent<HTMLDivElement>
  ) => {
    if (disabled) return;
    const current = thumb === 0 ? lowVal : highVal;
    const delta = e.shiftKey ? effectiveShiftStep : step;

    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      setLastActiveThumb(thumb);
      emitThumbValue(thumb, current + delta);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      setLastActiveThumb(thumb);
      emitThumbValue(thumb, current - delta);
    } else if (e.key === "PageUp") {
      e.preventDefault();
      setLastActiveThumb(thumb);
      emitThumbValue(thumb, current + effectiveShiftStep);
    } else if (e.key === "PageDown") {
      e.preventDefault();
      setLastActiveThumb(thumb);
      emitThumbValue(thumb, current - effectiveShiftStep);
    } else if (e.key === "Home") {
      e.preventDefault();
      setLastActiveThumb(thumb);
      emitThumbValue(thumb, thumb === 0 ? min : lowVal + minGap);
    } else if (e.key === "End") {
      e.preventDefault();
      setLastActiveThumb(thumb);
      emitThumbValue(thumb, thumb === 0 && isRange ? highVal - minGap : max);
    }
  };

  const isDragging = draggingThumb !== null;
  const rangeLeftPct = isRange ? lowPct : 0;
  const rangeWidthPct = isRange ? Math.max(0, highPct - lowPct) : lowPct;

  const thumbs: Array<{
    index: 0 | 1;
    val: number;
    pct: number;
    minBound: number;
    maxBound: number;
    label: string;
    isAccent: boolean;
  }> = isRange
    ? [
        {
          index: 0,
          val: lowVal,
          pct: lowPct,
          minBound: min,
          maxBound: Math.max(min, highVal - minGap),
          label: props.ariaLabels?.[0] ?? "Minimum value",
          isAccent: isConstrained && lowVal > min,
        },
        {
          index: 1,
          val: highVal,
          pct: highPct,
          minBound: Math.min(max, lowVal + minGap),
          maxBound: max,
          label: props.ariaLabels?.[1] ?? "Maximum value",
          isAccent: isConstrained && highVal < max,
        },
      ]
    : [
        {
          index: 0,
          val: lowVal,
          pct: lowPct,
          minBound: min,
          maxBound: max,
          label: props.ariaLabel ?? "Value",
          isAccent: isConstrained,
        },
      ];

  return (
    <div
      className={cn(
        "w-full select-none",
        disabled && "opacity-50 pointer-events-none",
        className
      )}
    >
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        style={{ touchAction: "none" }}
        className="relative h-7 flex items-center cursor-pointer"
      >
        {/* Hairline Base Track */}
        <div className="w-full h-[3px] bg-[var(--rule)] relative overflow-hidden">
          <div
            style={{
              left: `${rangeLeftPct}%`,
              width: `${rangeWidthPct}%`,
            }}
            className={cn(
              "absolute top-0 bottom-0",
              !isDragging &&
                "transition-[left,width,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
              isConstrained ? "bg-[var(--terracotta)]" : "bg-[var(--ink)]"
            )}
          />
        </div>

        {/* Interactive Thumb(s) */}
        {thumbs.map((thumb) => {
          const active = draggingThumb === thumb.index;
          const focused = focusedThumb === thumb.index;
          const showPill = showTooltip && (active || focused);
          const priorityZ =
            active || lastActiveThumb === thumb.index ? "z-30" : "z-20";

          return (
            <div
              key={thumb.index}
              ref={(el) => {
                thumbRefs.current[thumb.index] = el;
              }}
              id={thumb.index === 0 ? baseId : `${baseId}-max`}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={thumb.label}
              aria-valuemin={thumb.minBound}
              aria-valuemax={thumb.maxBound}
              aria-valuenow={thumb.val}
              aria-valuetext={formatValue(thumb.val)}
              aria-disabled={disabled}
              onPointerDown={(e) => handleThumbPointerDown(thumb.index, e)}
              onKeyDown={(e) => handleThumbKeyDown(thumb.index, e)}
              onFocus={() => {
                setFocusedThumb(thumb.index);
                setLastActiveThumb(thumb.index);
              }}
              onBlur={() =>
                setFocusedThumb((prev) => (prev === thumb.index ? null : prev))
              }
              style={{ left: `calc(${thumb.pct}% - 10px)` }}
              className={cn(
                "group/thumb absolute top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center rounded-full focus:outline-none cursor-grab active:cursor-grabbing",
                priorityZ,
                !isDragging &&
                  "transition-[left] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
              )}
            >
              {/* Live Floating Pill Tooltip (edge-clamped so it never clips at 0% or 100%) */}
              <AnimatePresence>
                {showPill && (
                  <m.div
                    initial={{ opacity: 0, y: 4, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 3, scale: 0.94 }}
                    transition={{ duration: 0.14, ease: KINETIC_EASE }}
                    className={cn(
                      "pointer-events-none absolute bottom-full mb-2 px-2.5 py-1 rounded-full bg-[var(--ink)] text-white text-[11px] font-bold tabular-nums whitespace-nowrap shadow-[0_6px_16px_-4px_rgba(0,13,16,0.28)]",
                      thumb.pct < 18
                        ? "left-0"
                        : thumb.pct > 82
                          ? "right-0"
                          : "left-1/2 -translate-x-1/2"
                    )}
                  >
                    {formatValue(thumb.val)}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute top-full -mt-[3px] w-1.5 h-1.5 rotate-45 bg-[var(--ink)]",
                        thumb.pct < 18
                          ? "left-[7px]"
                          : thumb.pct > 82
                            ? "right-[7px]"
                            : "left-1/2 -translate-x-1/2"
                      )}
                    />
                  </m.div>
                )}
              </AnimatePresence>

              {/* Editorial Circular Thumb */}
              <span
                className={cn(
                  "w-[18px] h-[18px] rounded-full border-2 border-white ring-1 ring-[var(--ink)]/25 flex items-center justify-center transition-[transform,background-color,box-shadow] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)]",
                  thumb.isAccent ? "bg-[var(--terracotta)]" : "bg-[var(--ink)]",
                  active
                    ? "scale-[1.22] ring-2 ring-[var(--ink)]/35 shadow-[0_4px_12px_-2px_rgba(0,13,16,0.32)]"
                    : "[@media(hover:hover)_and_(pointer:fine)]:group-hover/thumb:scale-[1.12]",
                  focused &&
                    "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-white"
                )}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white block" />
              </span>
            </div>
          );
        })}
      </div>

      {/* Optional Tick Marks */}
      {ticks && ticks.length > 0 && (
        <div className="relative h-4 mt-0.5 text-[10px] font-medium text-[var(--muted)] tabular-nums">
          {ticks.map((tick, idx) => {
            const pct = toPercent(tick, min, max);
            const isFirst = idx === 0;
            const isLast = idx === ticks.length - 1;
            return (
              <button
                key={tick}
                type="button"
                tabIndex={-1}
                onClick={() => {
                  const thumb = pickNearestThumb(tick);
                  setLastActiveThumb(thumb);
                  emitThumbValue(thumb, tick);
                }}
                style={{ left: `${pct}%` }}
                className={cn(
                  "absolute top-0 hover:text-[var(--ink)] transition-colors cursor-pointer",
                  isFirst
                    ? "translate-x-0"
                    : isLast
                      ? "-translate-x-full"
                      : "-translate-x-1/2"
                )}
              >
                {formatValue(tick)}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Endpoint Labels */}
      {showEndpoints && (!ticks || ticks.length === 0) && (
        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted)] tabular-nums mt-0.5">
          <span>{formatValue(min)}</span>
          <span>{formatValue(max)}</span>
        </div>
      )}
    </div>
  );
}
