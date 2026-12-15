"use client";

import { VoyaWordmark } from "@/components/ui/voya-logo";
import { createTangentConnector } from "@/lib/vector-craft";
import { cn } from "@/lib/utils";

const HERO_ARC = createTangentConnector({
  from: { x: 24, y: 54 },
  to: { x: 296, y: 54 },
  lift: 44,
  arrowHeadSize: 0,
});

interface VoyaHorizonArcProps {
  tone?: "sky" | "white" | "midnight";
  compact?: boolean;
  paused?: boolean;
  className?: string;
}

/**
 * Parametric C1-smooth flight trajectory schematic built via vector-craft.ts.
 * Pure compositor-driven SVG stroke-dashoffset glide so 60fps holds during heavy WebGL/Draco work.
 */
export function VoyaHorizonArc({
  tone = "white",
  compact = false,
  paused = false,
  className,
}: VoyaHorizonArcProps) {
  const isDark = tone === "midnight";
  const isSky = tone === "sky";
  const baselineColor = isDark
    ? "rgba(255, 255, 255, 0.18)"
    : isSky
      ? "rgba(0, 13, 16, 0.16)"
      : "var(--rule)";
  const trackColor = isDark
    ? "rgba(255, 255, 255, 0.26)"
    : isSky
      ? "rgba(0, 13, 16, 0.24)"
      : "var(--rule)";
  const originColor = isDark ? "#ffffff" : "var(--ink)";

  return (
    <svg
      viewBox="0 0 320 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn(
        "block select-none overflow-visible",
        compact ? "w-[200px] h-[45px]" : "w-[260px] sm:w-[320px] h-[58px] sm:h-[72px]",
        className
      )}
    >
      {/* Layer 1: Horizon Datum Baseline */}
      <line
        x1="24"
        y1="54"
        x2="296"
        y2="54"
        stroke={baselineColor}
        strokeWidth="1"
      />

      {/* Layer 2: Dashed Great-Circle Reference Track */}
      <path
        d={HERO_ARC.pathD}
        stroke={trackColor}
        strokeWidth="1.25"
        strokeDasharray="3 5"
      />

      {/* Layer 3: Origin & Destination Datum Nodes */}
      <circle cx="24" cy="54" r="2.5" fill={originColor} />
      <circle cx="296" cy="54" r="2.5" fill="var(--terracotta)" />

      {/* Layer 4: Kinetic Terracotta Transit Glide */}
      <path
        d={HERO_ARC.pathD}
        pathLength={100}
        stroke="var(--terracotta)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray="24 100"
        className={paused ? undefined : "voya-arc-glide"}
      />
    </svg>
  );
}

export interface VoyaLoadingScreenProps {
  variant: "hero" | "route" | "inline";
  tone?: "sky" | "midnight";
  /** Renders full-viewport splash curtain on initial session arrival vs lightweight stage veil on repeat visits */
  fullscreen?: boolean;
  /** 0-100 determinate progress for the 3D Hero stage */
  progress?: number;
  /** Signals exit choreography on hero/inline overlays */
  isReady?: boolean;
  /** Accelerated dissolve on repeat in-session visits to '/' */
  fastExit?: boolean;
  label?: string;
  className?: string;
}

export function VoyaLoadingScreen({
  variant,
  tone = "sky",
  fullscreen = true,
  progress = 0,
  isReady = false,
  fastExit = false,
  label,
  className,
}: VoyaLoadingScreenProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const isDark = tone === "midnight";

  if (variant === "hero") {
    if (!fullscreen) {
      return (
        <div
          role="status"
          aria-live="polite"
          aria-busy={!isReady}
          data-loading-stage={isReady ? "ready" : "loading"}
          data-loading-mode="stage"
          className={cn(
            "absolute inset-0 z-10 pointer-events-none select-none overflow-hidden flex items-center justify-center transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
            isReady ? "opacity-0" : "opacity-100",
            isDark
              ? "bg-[var(--midnight)] text-white"
              : "bg-gradient-to-b from-[#7aa6d4] via-[#c7dcf0] to-white text-[var(--ink)]",
            className
          )}
        >
          <VoyaHorizonArc tone={tone} compact paused={isReady} />
          <span className="sr-only">
            {isReady ? "Scene ready" : `Loading ${clamped} percent`}
          </span>
        </div>
      );
    }

    const exitDuration = fastExit ? "duration-200" : "duration-[560ms]";
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy={!isReady}
        data-loading-stage={isReady ? "ready" : "loading"}
        data-loading-mode="fullscreen"
        style={{
          clipPath: isReady ? "inset(0 0 100% 0)" : "inset(0 0 0 0)",
        }}
        className={cn(
          "fixed inset-0 z-[80] select-none overflow-hidden flex flex-col items-center justify-center px-6 sm:px-12 transition-[clip-path,opacity] ease-[cubic-bezier(0.22,1,0.36,1)] voya-curtain-enter",
          exitDuration,
          isReady ? "opacity-0 pointer-events-none" : "opacity-100 pointer-events-auto",
          isDark
            ? "bg-[var(--midnight)] text-white"
            : "bg-gradient-to-b from-white via-[#f3f8fd] to-[#d3e3f2] text-[var(--ink)]",
          className
        )}
      >
        <div className="w-full max-w-[380px] flex flex-col items-center gap-7 sm:gap-8">
          <div className="voya-wordmark-wipe">
            <VoyaWordmark
              className={cn(
                "h-[clamp(52px,6.8vw,96px)] w-auto block",
                isDark ? "text-white" : "text-[var(--ink)]"
              )}
            />
          </div>

          <VoyaHorizonArc tone={isDark ? "midnight" : "sky"} paused={isReady} />

          {/* 1px Architectural Progress Rule + Tabular Counter */}
          <div className="w-full max-w-[320px] space-y-2.5">
            <div
              className={cn(
                "relative w-full h-px overflow-hidden",
                isDark ? "bg-white/20" : "bg-[var(--ink)]/16"
              )}
            >
              <div
                style={{ transform: `scaleX(${Math.max(0.04, clamped / 100)})` }}
                className={cn(
                  "absolute inset-0 origin-left transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
                  isDark ? "bg-white" : "bg-[var(--ink)]"
                )}
              />
            </div>

            <div className="flex items-center justify-between text-[13px] leading-none tracking-[-0.01em] tabular-nums">
              <span className={isDark ? "text-white/70" : "text-[var(--muted)]"}>
                {label || "Preparing your journey"}
              </span>
              <span className={cn("font-semibold", isDark ? "text-white" : "text-[var(--ink)]")}>
                {String(clamped).padStart(2, "0")}%
              </span>
            </div>
          </div>
        </div>
        <span className="sr-only">
          {isReady ? "Scene ready" : `Loading ${clamped} percent`}
        </span>
      </div>
    );
  }

  if (variant === "inline") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy={!isReady}
        className={cn(
          "absolute inset-0 z-10 pointer-events-none select-none flex flex-col items-center justify-center gap-2.5 transition-opacity duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]",
          isReady ? "opacity-0" : "opacity-100",
          className
        )}
      >
        <div className="voya-inline-enter flex flex-col items-center gap-2.5">
          <VoyaHorizonArc tone={tone} compact paused={isReady} />
          {label && (
            <p className="text-xs font-medium text-[var(--muted)] tracking-[-0.01em]">
              {label}
            </p>
          )}
        </div>
        <span className="sr-only">{label || "Loading interactive view"}</span>
      </div>
    );
  }

  // variant === "route" (used by app/(platform)/loading.tsx with 120ms anti-flash entry)
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex-1 min-h-[62vh] w-full bg-white flex flex-col items-center justify-center px-6 py-16 select-none",
        className
      )}
    >
      <div className="voya-route-enter w-full max-w-[320px] flex flex-col items-center gap-5">
        <div className="voya-wordmark-wipe">
          <VoyaWordmark size="header" className="text-[var(--ink)] block" />
        </div>

        <VoyaHorizonArc tone="white" compact />

        <div className="w-[200px] space-y-2 text-center">
          <div className="relative w-full h-px bg-[var(--rule)] overflow-hidden">
            <div className="absolute inset-0 bg-[var(--ink)] origin-left voya-link-sweep" />
          </div>
          <p className="text-xs font-medium text-[var(--muted)] tracking-[-0.01em]">
            {label || "Loading page"}
          </p>
        </div>
      </div>
    </div>
  );
}
