"use client";

import { useEffect, useEffectEvent, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { useLenis } from "lenis/react";
import { toast } from "sonner";
import {
  ArrowUpRightIcon,
  BookmarkIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  HeartIcon,
  RestartIcon,
  ShareIcon,
  SparklesIcon,
  StarIcon,
  StarOutlineIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

/** Shared tactile press transition for interactive buttons across Voya. */
export const TACTILE_BUTTON =
  "transition-[transform,color,background-color,border-color,opacity] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:active:scale-100";

export const KINETIC_EASE = [0.23, 1, 0.32, 1] as const;

export const KINETIC_TAP_SPRING = {
  type: "spring" as const,
  stiffness: 600,
  damping: 30,
};

const BURST_HEARTS = [
  { x: -22, y: -26, peakY: -34, rotate: -22, size: 11, delay: 0, duration: 0.56, tone: "text-[var(--terracotta)]" },
  { x: -8, y: -36, peakY: -44, rotate: -9, size: 13, delay: 0.03, duration: 0.62, tone: "text-[#ef7c5e]" },
  { x: 10, y: -34, peakY: -42, rotate: 12, size: 10, delay: 0.015, duration: 0.58, tone: "text-[var(--terracotta)]" },
  { x: 25, y: -22, peakY: -28, rotate: 24, size: 12, delay: 0.045, duration: 0.54, tone: "text-[#f29b82]" },
  { x: 2, y: -22, peakY: -30, rotate: 6, size: 9, delay: 0.06, duration: 0.5, tone: "text-[var(--terracotta)]" },
] as const;

const BURST_STARS = [
  { x: -18, y: -18, rotate: -28, size: 10, delay: 0, tone: "text-[var(--terracotta)]" },
  { x: 18, y: -16, rotate: 24, size: 11, delay: 0.02, tone: "text-[#f29b82]" },
  { x: -14, y: 15, rotate: -18, size: 9, delay: 0.04, tone: "text-[#ef7c5e]" },
  { x: 15, y: 14, rotate: 22, size: 9, delay: 0.03, tone: "text-[var(--terracotta)]" },
] as const;

const BURST_BOOKMARKS = [
  { x: -14, y: -22, rotate: -16, size: 10, delay: 0, icon: "sparkle" as const, tone: "text-[var(--terracotta)]" },
  { x: 14, y: -24, rotate: 18, size: 11, delay: 0.025, icon: "sparkle" as const, tone: "text-[#f29b82]" },
  { x: 0, y: -28, rotate: 0, size: 10, delay: 0.04, icon: "bookmark" as const, tone: "text-[var(--terracotta)]" },
] as const;

const BURST_SPARKS = [
  { x: 16, y: -6, size: 3.5, accent: true },
  { x: 9, y: -15, size: 2.5, accent: false },
  { x: -9, y: -15, size: 3.5, accent: true },
  { x: -16, y: -5, size: 2.5, accent: false },
  { x: -11, y: 13, size: 3, accent: true },
  { x: 11, y: 13, size: 2.5, accent: false },
] as const;

/**
 * Click-triggered shockwave ring + bespoke Solar icon particles (hearts, stars, bookmarks, or sparks).
 * Never animates on mount (burstId === 0); pure GPU transform + opacity.
 */
export function KineticBurst({
  burstId,
  variant = "sparks",
  ringClassName = "border-[var(--terracotta)]",
  primarySparkClassName = "bg-[var(--terracotta)]",
  secondarySparkClassName = "bg-[var(--cloud-blue)]",
}: {
  burstId: number;
  variant?: "hearts" | "stars" | "bookmarks" | "sparks";
  ringClassName?: string;
  primarySparkClassName?: string;
  secondarySparkClassName?: string;
}) {
  return (
    <AnimatePresence>
      {burstId > 0 && (
        <span
          key={burstId}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible z-20"
        >
          <m.span
            initial={{ scale: 0.45, opacity: 0.85 }}
            animate={{ scale: 2.05, opacity: 0 }}
            transition={{ duration: 0.32, ease: KINETIC_EASE }}
            className={cn(
              "absolute w-5 h-5 rounded-full border-[1.5px]",
              ringClassName
            )}
          />
          {variant === "hearts"
            ? BURST_HEARTS.map((heart, idx) => (
                <m.span
                  key={idx}
                  initial={{ x: 0, y: 2, scale: 0.4, rotate: 0, opacity: 0 }}
                  animate={{
                    x: [0, heart.x * 0.72, heart.x],
                    y: [2, heart.y, heart.peakY],
                    scale: [0.4, 1.12, 0.55],
                    rotate: [0, heart.rotate * 0.7, heart.rotate],
                    opacity: [0, 1, 0],
                  }}
                  transition={{
                    duration: heart.duration,
                    delay: heart.delay,
                    times: [0, 0.38, 1],
                    ease: KINETIC_EASE,
                  }}
                  className={cn(
                    "absolute inline-flex items-center justify-center drop-shadow-[0_2px_4px_rgba(0,13,16,0.18)]",
                    heart.tone
                  )}
                >
                  <HeartIcon style={{ width: heart.size, height: heart.size }} />
                </m.span>
              ))
            : variant === "stars"
              ? BURST_STARS.map((star, idx) => (
                  <m.span
                    key={idx}
                    initial={{ x: 0, y: 0, scale: 0.35, rotate: 0, opacity: 0 }}
                    animate={{
                      x: [0, star.x * 0.8, star.x],
                      y: [0, star.y * 0.8, star.y],
                      scale: [0.35, 1.15, 0.4],
                      rotate: [0, star.rotate, star.rotate * 1.4],
                      opacity: [0, 1, 0],
                    }}
                    transition={{
                      duration: 0.46,
                      delay: star.delay,
                      times: [0, 0.4, 1],
                      ease: KINETIC_EASE,
                    }}
                    className={cn("absolute inline-flex items-center justify-center", star.tone)}
                  >
                    <StarIcon style={{ width: star.size, height: star.size }} />
                  </m.span>
                ))
              : variant === "bookmarks"
                ? BURST_BOOKMARKS.map((item, idx) => (
                    <m.span
                      key={idx}
                      initial={{ x: 0, y: 0, scale: 0.4, rotate: 0, opacity: 0 }}
                      animate={{
                        x: [0, item.x * 0.75, item.x],
                        y: [0, item.y * 0.75, item.y],
                        scale: [0.4, 1.1, 0.45],
                        rotate: [0, item.rotate, item.rotate],
                        opacity: [0, 1, 0],
                      }}
                      transition={{
                        duration: 0.48,
                        delay: item.delay,
                        times: [0, 0.38, 1],
                        ease: KINETIC_EASE,
                      }}
                      className={cn("absolute inline-flex items-center justify-center", item.tone)}
                    >
                      {item.icon === "bookmark" ? (
                        <BookmarkIcon style={{ width: item.size, height: item.size }} />
                      ) : (
                        <SparklesIcon style={{ width: item.size, height: item.size }} />
                      )}
                    </m.span>
                  ))
                : BURST_SPARKS.map((spark, idx) => (
                    <m.span
                      key={idx}
                      initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                      animate={{ x: spark.x, y: spark.y, scale: 0.2, opacity: 0 }}
                      transition={{ duration: 0.36, ease: KINETIC_EASE }}
                      style={{ width: spark.size, height: spark.size }}
                      className={cn(
                        "absolute rounded-full",
                        spark.accent ? primarySparkClassName : secondarySparkClassName
                      )}
                    />
                  ))}
        </span>
      )}
    </AnimatePresence>
  );
}

/**
 * Dual-arrow takeoff conveyor for primary Voya CTAs (place inside a `group` button/link).
 * Lead arrow exits top-right while a trailing arrow glides in from bottom-left on pointer hover.
 */
export function KineticTakeoffArrow({
  className = "w-4 h-4",
}: {
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("relative inline-flex items-center justify-center overflow-hidden shrink-0", className)}
    >
      <ArrowUpRightIcon
        className="w-full h-full transition-[transform,opacity] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-full [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-full [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-0"
      />
      <ArrowUpRightIcon
        className="w-full h-full absolute inset-0 -translate-x-full translate-y-full opacity-0 transition-[transform,opacity] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-y-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100"
      />
    </span>
  );
}

/**
 * Directional rolling counter (rolls up on increment, down on decrement).
 * Uses initial={false} so page hydration stays completely still.
 */
export function RollingCount({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const [tracker, setTracker] = useState<{ prev: number; dir: 1 | -1 }>({
    prev: value,
    dir: 1,
  });

  if (tracker.prev !== value) {
    setTracker({
      prev: value,
      dir: value > tracker.prev ? 1 : -1,
    });
  }

  const dir = tracker.dir;

  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center overflow-hidden h-[1.2em] leading-[1.2] tabular-nums",
        className
      )}
    >
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <m.span
          key={value}
          custom={dir}
          initial={{ y: dir * 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: dir * -10, opacity: 0 }}
          transition={{ duration: 0.18, ease: KINETIC_EASE }}
          className="inline-block"
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

const RATING_LABELS: Record<number, string> = {
  1: "Very Poor",
  2: "Poor",
  3: "Average",
  4: "Good",
  5: "Excellent",
};

/**
 * Click-to-copy control with spring Copy/Share -> Check morph and optional toast.
 */
export function CopyButton({
  value,
  label,
  copiedLabel = "Copied",
  variant = "copy",
  toastMessage,
  ariaLabel,
  className,
}: {
  value: string | (() => string);
  label?: string;
  copiedLabel?: string;
  variant?: "copy" | "share";
  toastMessage?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [stampId, setStampId] = useState(0);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    let text = typeof value === "function" ? value() : value;
    if (!text) return;
    if (variant === "share" && text.startsWith("/") && typeof window !== "undefined") {
      text = `${window.location.origin}${text}`;
    }
    const toastId = `copy-${variant}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setStampId((n) => n + 1);
      if (toastMessage) toast.success(toastMessage, { id: toastId });
    } catch {
      try {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (ok) {
          setCopied(true);
          setStampId((n) => n + 1);
          if (toastMessage) toast.success(toastMessage, { id: toastId });
          return;
        }
      } catch {
        // fall through to error toast
      }
      toast.error("Could not copy to clipboard.", { id: toastId });
    }
  }

  const IdleIcon = variant === "share" ? ShareIcon : CopyIcon;
  const activeText = copied ? copiedLabel : label;

  return (
    <m.button
      type="button"
      onClick={() => void handleCopy()}
      whileTap={{ scale: 0.92 }}
      transition={KINETIC_TAP_SPRING}
      aria-label={ariaLabel || (label ? `${label}` : "Copy to clipboard")}
      className={cn(
        "relative overflow-visible inline-flex items-center justify-center gap-1.5 cursor-pointer select-none transition-[color,background-color,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)]",
        className
      )}
    >
      <span className="relative inline-flex items-center justify-center w-3.5 h-3.5 overflow-visible">
        <AnimatePresence>
          {stampId > 0 && copied && (
            <m.span
              key={stampId}
              aria-hidden="true"
              initial={{ scale: 0.55, opacity: 0.8 }}
              animate={{ scale: 1.9, opacity: 0 }}
              transition={{ duration: 0.3, ease: KINETIC_EASE }}
              className="pointer-events-none absolute w-4 h-4 rounded-full border-[1.5px] border-[var(--status-confirmed)]"
            />
          )}
        </AnimatePresence>
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={copied ? "copied" : "idle"}
            initial={
              copied
                ? { scale: 0.55, rotate: -22, opacity: 0 }
                : { y: 6, opacity: 0 }
            }
            animate={
              copied
                ? { scale: [0.55, 1.24, 1], rotate: [-22, 6, 0], opacity: 1 }
                : { y: 0, opacity: 1 }
            }
            exit={
              copied
                ? { scale: 0.75, opacity: 0 }
                : { y: -6, rotate: -14, opacity: 0 }
            }
            transition={{ duration: 0.22, ease: KINETIC_EASE }}
            className="inline-flex items-center justify-center"
          >
            {copied ? (
              <CheckIcon className="w-3.5 h-3.5 text-[var(--status-confirmed)]" />
            ) : (
              <IdleIcon className="w-3.5 h-3.5" />
            )}
          </m.span>
        </AnimatePresence>
      </span>
      {activeText && (
        <span className="relative inline-flex overflow-hidden h-[1.25em] leading-[1.25]">
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span
              key={copied ? "copied-label" : "idle-label"}
              initial={{ y: copied ? 8 : -8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: copied ? -8 : 8, opacity: 0 }}
              transition={{ duration: 0.16, ease: KINETIC_EASE }}
              className="inline-block whitespace-nowrap"
            >
              {activeText}
            </m.span>
          </AnimatePresence>
        </span>
      )}
    </m.button>
  );
}

/**
 * Smooth vertical expand/collapse wrapper for inline drawers, forms, and confirmations.
 */
export function CollapsibleSection({
  isOpen,
  children,
  className,
}: {
  isOpen: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <m.div
          layout
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className={cn("overflow-hidden", className)}
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Shared spring-driven layoutId underline or pill indicator for tabs and segmented toggles.
 */
export function SlidingTabIndicator({
  layoutId,
  className,
}: {
  layoutId: string;
  className?: string;
}) {
  return (
    <m.span
      layoutId={layoutId}
      aria-hidden="true"
      transition={{ type: "spring", stiffness: 480, damping: 36 }}
      className={className}
    />
  );
}

/**
 * Interactive 1–5 star selector with hover preview, spring selection pop, and radiogroup accessibility.
 */
export function StarRatingPicker({
  value,
  onChange,
  disabled = false,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [wave, setWave] = useState<{ id: number; target: number }>({ id: 0, target: 0 });
  const displayValue = hovered ?? value;

  function handleSelectStar(star: number) {
    setWave((prev) => ({ id: prev.id + 1, target: star }));
    onChange(star);
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <div
        role="radiogroup"
        aria-label="Rating out of 5 stars"
        onMouseLeave={() => setHovered(null)}
        className="inline-flex items-center gap-1 overflow-visible"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= displayValue;
          const isSelected = star === value;
          const inWave = wave.id > 0 && star <= wave.target;
          const isWaveTip = wave.id > 0 && star === wave.target;

          return (
            <m.button
              key={star}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`${star} ${star === 1 ? "star" : "stars"} — ${RATING_LABELS[star]}`}
              disabled={disabled}
              whileTap={{ scale: 0.86 }}
              transition={KINETIC_TAP_SPRING}
              onMouseEnter={() => setHovered(star)}
              onFocus={() => setHovered(star)}
              onBlur={() => setHovered(null)}
              onClick={() => handleSelectStar(star)}
              className="relative overflow-visible p-1 cursor-pointer disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 transition-transform duration-150"
            >
              {isWaveTip && <KineticBurst burstId={wave.id} variant="stars" />}
              <m.span
                key={inWave ? `wave-${wave.id}-${star}` : `idle-${star}`}
                initial={inWave ? { scale: 0.78, rotate: -14 } : false}
                animate={
                  inWave
                    ? { scale: [0.78, 1.34, 0.96, 1], rotate: [-14, 7, -2, 0] }
                    : { scale: 1, rotate: 0 }
                }
                transition={{
                  duration: 0.34,
                  delay: inWave ? (star - 1) * 0.038 : 0,
                  times: [0, 0.42, 0.76, 1],
                  ease: KINETIC_EASE,
                }}
                className="relative z-10 inline-flex"
              >
                {filled ? (
                  <StarIcon className="w-6 h-6 text-[var(--terracotta)]" />
                ) : (
                  <StarOutlineIcon className="w-6 h-6 text-[var(--rule)]" />
                )}
              </m.span>
            </m.button>
          );
        })}
      </div>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] tabular-nums min-w-[116px]">
        <RollingCount value={displayValue} />
        <span>/ 5 ·</span>
        <span className="relative inline-flex overflow-hidden h-[1.25em] leading-[1.25]">
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span
              key={displayValue}
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -8, opacity: 0 }}
              transition={{ duration: 0.16, ease: KINETIC_EASE }}
              className="inline-block whitespace-nowrap"
            >
              {RATING_LABELS[displayValue] ?? ""}
            </m.span>
          </AnimatePresence>
        </span>
      </span>
    </div>
  );
}

/**
 * Portal-mounted editorial confirmation / reason dialog replacing native window.confirm,
 * window.prompt, and bare <dialog> elements.
 */
export function EditorialConfirmDialog({
  isOpen,
  title,
  description,
  icon,
  children,
  confirmLabel = "Confirm",
  busyLabel = "Processing…",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
  error,
  reasonLabel,
  reasonPlaceholder,
  reasonRequired = false,
  reasonMaxLength = 300,
  onClose,
  onConfirm,
}: {
  isOpen: boolean;
  title: string;
  description?: string;
  icon?: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  busy?: boolean;
  error?: string | null;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonRequired?: boolean;
  reasonMaxLength?: number;
  onClose: () => void;
  onConfirm: (reason?: string) => void | Promise<void>;
}) {
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const handleEscapeKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape" && !busy) {
      onClose();
    }
  });

  // Escape key & Lenis + body scroll lock with clean previousOverflow restoration
  useEffect(() => {
    if (!isOpen) return;
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => handleEscapeKey(e);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
    };
  }, [isOpen, lenis]);

  const handleClose = () => {
    if (busy) return;
    setReason("");
    setLocalError(null);
    onClose();
  };

  const handleConfirm = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (reasonLabel && reasonRequired && !trimmed) {
      setLocalError("Please provide a brief reason before continuing.");
      return;
    }
    setLocalError(null);
    await onConfirm(trimmed || undefined);
  };

  if (!isMounted) return null;

  const activeError = error || localError;

  return createPortal(
    <AnimatePresence
      onExitComplete={() => {
        setReason("");
        setLocalError(null);
      }}
    >
      {isOpen && (
        <m.div
          key="editorial-confirm-dialog"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={handleClose}
          data-lenis-prevent
          className="fixed inset-0 z-[120] bg-[var(--ink)]/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <m.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] p-6 sm:p-8 space-y-5 text-left shadow-[0_24px_64px_-24px_rgba(9,15,19,0.28)]"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--rule)]">
              <div className="flex items-center gap-2 min-w-0">
                {icon}
                <h2 id={titleId} className="text-base font-bold text-[var(--ink)] truncate">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleClose}
                aria-label="Close dialog"
                className={cn(
                  "w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--ink)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0",
                  TACTILE_BUTTON
                )}
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            {description && (
              <p className="text-sm leading-relaxed text-[var(--muted)]">{description}</p>
            )}

            {children}

            {reasonLabel && (
              <div>
                <label
                  htmlFor={reasonId}
                  className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                >
                  {reasonLabel}
                </label>
                <textarea
                  id={reasonId}
                  rows={3}
                  maxLength={reasonMaxLength}
                  value={reason}
                  disabled={busy}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder={reasonPlaceholder}
                  className="w-full px-3 py-2 text-xs border border-[var(--rule)] focus:border-[var(--ink)] rounded-none bg-white text-[var(--ink)] outline-none resize-none transition-colors disabled:opacity-60"
                />
                <div className="text-[10px] text-[var(--muted)] text-right mt-1 tabular-nums">
                  {reason.length}/{reasonMaxLength} characters
                </div>
              </div>
            )}

            {activeError && (
              <p
                role="alert"
                className="text-xs text-[var(--status-alert)] font-medium p-3 bg-[var(--status-alert-bg)] border border-[var(--status-alert)]"
              >
                {activeError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleClose}
                className={cn(
                  "px-5 py-2.5 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                  TACTILE_BUTTON
                )}
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className={cn(
                  "px-6 py-2.5 text-white text-xs font-semibold rounded-full inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                  tone === "danger"
                    ? "bg-[var(--status-alert)] hover:opacity-90"
                    : "bg-[var(--ink)] hover:bg-[var(--midnight)]",
                  TACTILE_BUTTON
                )}
              >
                {busy && <RestartIcon className="w-3.5 h-3.5 animate-spin" />}
                <span>{busy ? busyLabel : confirmLabel}</span>
              </button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/**
 * Portal-mounted editorial modal shell replacing bare native <dialog> elements.
 * Supports Lenis scroll locking, Escape key dismissal, backdrop blur, and clean z-index
 * stacking underneath floating z-[130] dropdowns/date-pickers.
 */
export function EditorialModal({
  isOpen,
  title,
  subtitle,
  onClose,
  busy = false,
  maxWidthClass = "max-w-lg",
  children,
}: {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  busy?: boolean;
  maxWidthClass?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const handleEscapeKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape" && !busy) {
      onClose();
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => handleEscapeKey(e);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
    };
  }, [isOpen, lenis]);

  if (!isMounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="editorial-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => {
            if (!busy) onClose();
          }}
          data-lenis-prevent
          className="fixed inset-0 z-[120] bg-[var(--ink)]/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <m.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "w-full max-h-[90vh] overflow-y-auto bg-white border border-[var(--ink)] rounded-none rounded-br-[28px] shadow-[0_24px_60px_rgba(32,33,33,0.18)]",
              maxWidthClass
            )}
          >
            <div className="sticky top-0 z-10 bg-white flex items-start justify-between gap-4 px-6 sm:px-7 py-5 border-b border-[var(--rule)]">
              <div className="min-w-0">
                <h3
                  id={titleId}
                  className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[var(--ink)] leading-snug"
                >
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-xs text-[var(--muted)] mt-1">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Close modal"
                className={cn(
                  "w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--ink)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0",
                  TACTILE_BUTTON
                )}
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 sm:px-7 py-6">{children}</div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
