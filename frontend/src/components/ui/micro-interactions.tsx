"use client";

import { useEffect, useEffectEvent, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { useLenis } from "lenis/react";
import { toast } from "sonner";
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  RestartIcon,
  ShareIcon,
  StarIcon,
  StarOutlineIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

/** Shared tactile press transition for interactive buttons across Voya. */
export const TACTILE_BUTTON =
  "transition-[transform,color,background-color,border-color,opacity] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:active:scale-100";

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
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (toastMessage) toast.success(toastMessage);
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
          if (toastMessage) toast.success(toastMessage);
          return;
        }
      } catch {
        // fall through to error toast
      }
      toast.error("Could not copy to clipboard.");
    }
  }

  const IdleIcon = variant === "share" ? ShareIcon : CopyIcon;

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={ariaLabel || (label ? `${label}` : "Copy to clipboard")}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 cursor-pointer",
        TACTILE_BUTTON,
        className
      )}
    >
      <m.span
        key={copied ? "copied" : "idle"}
        initial={{ scale: 0.72, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 22 }}
        className="inline-flex items-center justify-center"
      >
        {copied ? (
          <CheckIcon className="w-3.5 h-3.5 text-[var(--status-confirmed)]" />
        ) : (
          <IdleIcon className="w-3.5 h-3.5" />
        )}
      </m.span>
      {(label || copied) && (
        <span>{copied ? copiedLabel : label}</span>
      )}
    </button>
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
  const displayValue = hovered ?? value;

  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <div
        role="radiogroup"
        aria-label="Rating out of 5 stars"
        onMouseLeave={() => setHovered(null)}
        className="inline-flex items-center gap-1"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= displayValue;
          const isSelected = star === value;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`${star} ${star === 1 ? "star" : "stars"} — ${RATING_LABELS[star]}`}
              disabled={disabled}
              onMouseEnter={() => setHovered(star)}
              onFocus={() => setHovered(star)}
              onBlur={() => setHovered(null)}
              onClick={() => onChange(star)}
              className="p-1 cursor-pointer disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] transition-transform duration-150 hover:scale-110 active:scale-95"
            >
              <m.span
                key={`${star}-${isSelected ? "sel" : filled ? "on" : "off"}`}
                initial={isSelected ? { scale: 0.78 } : false}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 20 }}
                className="inline-flex"
              >
                {filled ? (
                  <StarIcon className="w-6 h-6 text-[var(--terracotta)]" />
                ) : (
                  <StarOutlineIcon className="w-6 h-6 text-[var(--rule)]" />
                )}
              </m.span>
            </button>
          );
        })}
      </div>
      <span className="text-xs font-semibold text-[var(--ink)] tabular-nums min-w-[100px]">
        {displayValue} / 5 · {RATING_LABELS[displayValue] ?? ""}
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
