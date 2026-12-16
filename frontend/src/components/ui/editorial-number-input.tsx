"use client";

import { useCallback, useEffect, useRef } from "react";
import { MinusIcon, PlusIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export interface EditorialNumberInputProps {
  id?: string;
  name?: string;
  value: string | number;
  onChange: (value: string) => void;
  onBlur?: () => void;
  min?: number;
  max?: number;
  step?: number;
  shiftStep?: number;
  allowDecimal?: boolean;
  controls?: "none" | "stepper";
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  size?: "xs" | "sm" | "md";
  tone?: "default" | "panel";
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  ariaLabel?: string;
  decrementLabel?: string;
  incrementLabel?: string;
  className?: string;
  inputClassName?: string;
}

function getDecimalPlaces(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const str = String(n);
  const dot = str.indexOf(".");
  return dot === -1 ? 0 : str.length - dot - 1;
}

function roundToPrecision(n: number, precision: number): number {
  const factor = Math.pow(10, precision);
  return Math.round(n * factor) / factor;
}

function clampNumber(n: number, min?: number, max?: number): number {
  let out = n;
  if (typeof min === "number" && Number.isFinite(min)) out = Math.max(min, out);
  if (typeof max === "number" && Number.isFinite(max)) out = Math.min(max, out);
  return out;
}

function sanitizeDraft(raw: string, allowDecimal: boolean, allowNegative: boolean): string {
  let out = "";
  let hasDot = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch >= "0" && ch <= "9") {
      out += ch;
    } else if (allowDecimal && ch === "." && !hasDot) {
      hasDot = true;
      out += ch;
    } else if (allowNegative && ch === "-" && i === 0 && out.length === 0) {
      out += ch;
    }
  }
  return out;
}

/**
 * Shared Voya Swiss-editorial numeric input.
 * - Zero native browser spinners or accidental mouse-wheel edits.
 * - `controls="none"` for exact currency/price/budget entry with optional prefix/suffix.
 * - `controls="stepper"` for discrete bounded counts with hairline −/+ buttons and press-and-hold acceleration.
 */
export function EditorialNumberInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  min,
  max,
  step = 1,
  shiftStep,
  allowDecimal,
  controls = "none",
  prefix,
  suffix,
  placeholder,
  size = "md",
  tone = "default",
  required = false,
  disabled = false,
  readOnly = false,
  ariaLabel,
  decrementLabel,
  incrementLabel,
  className,
  inputClassName,
}: EditorialNumberInputProps) {
  const isDecimal = allowDecimal ?? (step > 0 && !Number.isInteger(step));
  const allowNegative = typeof min === "number" && min < 0;
  const effectiveShiftStep = shiftStep ?? step * 10;
  const precision = Math.max(
    getDecimalPlaces(step),
    getDecimalPlaces(effectiveShiftStep),
    isDecimal ? 2 : 0
  );

  const strValue = value === null || value === undefined ? "" : String(value);
  const parsed = strValue.trim() === "" ? NaN : Number(strValue);
  const isNumeric = Number.isFinite(parsed);

  const latestRef = useRef({
    strValue,
    parsed,
    isNumeric,
    min,
    max,
    step,
    precision,
    onChange,
  });
  useEffect(() => {
    latestRef.current = {
      strValue,
      parsed,
      isNumeric,
      min,
      max,
      step,
      precision,
      onChange,
    };
  });

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const stopHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const applyDelta = useCallback((delta: number) => {
    const cur = latestRef.current;
    const base = cur.isNumeric
      ? cur.parsed
      : typeof cur.min === "number" && Number.isFinite(cur.min)
        ? delta > 0
          ? cur.min - delta
          : cur.min
        : 0;
    const rawNext = base + delta;
    const clamped = clampNumber(rawNext, cur.min, cur.max);
    const rounded = roundToPrecision(clamped, cur.precision);
    cur.onChange(String(rounded));
  }, []);

  const startHold = (direction: 1 | -1) => {
    if (disabled || readOnly) return;
    stopHold();
    applyDelta(direction * step);

    let ticks = 0;
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        ticks += 1;
        const accel = ticks > 12 ? effectiveShiftStep : step;
        applyDelta(direction * accel);
      }, 85);
    }, 360);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = sanitizeDraft(e.target.value, isDecimal, allowNegative);
    onChange(cleaned);
  };

  const commitClamped = () => {
    if (strValue.trim() === "" || strValue === "-" || strValue === ".") {
      if (strValue === "-" || strValue === ".") onChange("");
      return;
    }
    const num = Number(strValue);
    if (!Number.isFinite(num)) {
      onChange("");
      return;
    }
    const clamped = clampNumber(num, min, max);
    const rounded = isDecimal ? roundToPrecision(clamped, precision) : Math.round(clamped);
    if (String(rounded) !== strValue) {
      onChange(String(rounded));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled || readOnly) return;
    const deltaStep = e.shiftKey ? effectiveShiftStep : step;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      applyDelta(deltaStep);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      applyDelta(-deltaStep);
    } else if (e.key === "PageUp") {
      e.preventDefault();
      applyDelta(effectiveShiftStep);
    } else if (e.key === "PageDown") {
      e.preventDefault();
      applyDelta(-effectiveShiftStep);
    } else if (e.key === "Home" && typeof min === "number" && Number.isFinite(min)) {
      e.preventDefault();
      onChange(String(min));
    } else if (e.key === "End" && typeof max === "number" && Number.isFinite(max)) {
      e.preventDefault();
      onChange(String(max));
    }
  };

  const atMin =
    isNumeric && typeof min === "number" && Number.isFinite(min) && parsed <= min;
  const atMax =
    isNumeric && typeof max === "number" && Number.isFinite(max) && parsed >= max;

  const heightClass =
    size === "xs" ? "h-8" : size === "sm" ? "h-9" : "h-11";
  const textClass =
    size === "xs" ? "text-xs" : size === "sm" ? "text-xs" : "text-sm";
  const stepBtnWidth =
    size === "xs" ? "w-6" : size === "sm" ? "w-7" : "w-8";
  const stepIconClass =
    size === "xs" ? "w-2.5 h-2.5" : "w-3 h-3";

  return (
    <div
      className={cn(
        "group/num inline-flex items-stretch w-full border border-[var(--rule)] rounded-none transition-colors duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] focus-within:border-[var(--ink)]",
        tone === "panel" ? "bg-[var(--panel-gray)]" : "bg-white",
        disabled && "opacity-55 cursor-not-allowed bg-[var(--panel-gray)]",
        heightClass,
        className
      )}
    >
      {prefix && (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex items-center shrink-0 select-none font-semibold text-[var(--muted)] tabular-nums",
            size === "xs" ? "pl-2 pr-1 text-[10px]" : "pl-3 pr-1 text-[11px]"
          )}
        >
          {prefix}
        </span>
      )}

      <input
        id={id}
        name={name}
        type="text"
        role="spinbutton"
        inputMode={isDecimal ? "decimal" : "numeric"}
        autoComplete="off"
        spellCheck={false}
        value={strValue}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        aria-label={ariaLabel}
        aria-valuemin={typeof min === "number" && Number.isFinite(min) ? min : undefined}
        aria-valuemax={typeof max === "number" && Number.isFinite(max) ? max : undefined}
        aria-valuenow={isNumeric ? parsed : undefined}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onWheel={(e) => {
          if (document.activeElement === e.currentTarget) {
            e.currentTarget.blur();
          }
        }}
        onBlur={() => {
          commitClamped();
          onBlur?.();
        }}
        className={cn(
          "min-w-0 flex-1 bg-transparent font-semibold text-[var(--ink)] placeholder:font-normal placeholder:text-[var(--muted)]/75 focus:outline-none tabular-nums",
          textClass,
          prefix ? "pl-1" : size === "xs" ? "pl-2" : "pl-3",
          suffix || controls === "stepper" ? "pr-1.5" : size === "xs" ? "pr-2" : "pr-3",
          inputClassName
        )}
      />

      {suffix && (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex items-center shrink-0 select-none font-medium text-[var(--muted)]",
            controls === "stepper"
              ? "pr-2 text-[11px]"
              : size === "xs"
                ? "pr-2 text-[10px]"
                : "pr-3 text-[11px]"
          )}
        >
          {suffix}
        </span>
      )}

      {controls === "stepper" && (
        <div className="inline-flex items-stretch shrink-0 border-l border-[var(--rule)] divide-x divide-[var(--rule)]">
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled || readOnly || atMin}
            aria-label={decrementLabel || (ariaLabel ? `Decrease ${ariaLabel}` : "Decrease value")}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              startHold(-1);
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            className={cn(
              "inline-flex items-center justify-center text-[var(--ink)] transition-[transform,background-color,color] duration-[120ms] ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--panel-gray)] active:scale-[0.92] disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none",
              stepBtnWidth
            )}
          >
            <MinusIcon className={stepIconClass} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled || readOnly || atMax}
            aria-label={incrementLabel || (ariaLabel ? `Increase ${ariaLabel}` : "Increase value")}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              startHold(1);
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            className={cn(
              "inline-flex items-center justify-center text-[var(--ink)] transition-[transform,background-color,color] duration-[120ms] ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--panel-gray)] active:scale-[0.92] disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none",
              stepBtnWidth
            )}
          >
            <PlusIcon className={stepIconClass} />
          </button>
        </div>
      )}
    </div>
  );
}
