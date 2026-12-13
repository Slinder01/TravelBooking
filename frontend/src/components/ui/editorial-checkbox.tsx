"use client";

import { useId } from "react";
import { AnimatePresence, m } from "motion/react";
import { cn } from "@/lib/utils";

interface EditorialCheckboxProps {
  id?: string;
  checked: boolean;
  disabled?: boolean;
  hasError?: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Custom Voya editorial checkbox matching DESIGN.md geometry
 * (sharp container with selective lower-right curve and animated checkmark stroke).
 */
export function EditorialCheckbox({
  id,
  checked,
  disabled = false,
  hasError = false,
  onChange,
  children,
  className,
}: EditorialCheckboxProps) {
  const autoId = useId();
  const controlId = id || autoId;
  const labelId = `${controlId}-label`;

  const toggle = () => {
    if (!disabled) onChange(!checked);
  };

  return (
    <div
      className={cn(
        "flex items-start gap-3 select-none",
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        className
      )}
    >
      <m.button
        id={controlId}
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-labelledby={labelId}
        disabled={disabled}
        onClick={toggle}
        whileTap={disabled ? undefined : { scale: 0.92 }}
        transition={{ duration: 0.12 }}
        className={cn(
          "mt-0.5 w-5 h-5 flex-shrink-0 rounded-none rounded-br-[6px] border flex items-center justify-center transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
          checked
            ? "bg-[var(--ink)] border-[var(--ink)] text-white"
            : hasError
            ? "bg-[var(--status-alert-bg)] border-[var(--status-alert)] text-[var(--status-alert)]"
            : "bg-white border-[var(--rule)] hover:border-[var(--ink)] text-white"
        )}
      >
        <AnimatePresence initial={false}>
          {checked && (
            <svg
              viewBox="0 0 14 14"
              fill="none"
              aria-hidden="true"
              className="w-3 h-3"
            >
              <m.path
                d="M2.5 7.2L5.6 10.3L11.5 3.8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                exit={{ pathLength: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
          )}
        </AnimatePresence>
      </m.button>

      <label
        id={labelId}
        htmlFor={controlId}
        className={cn(
          "text-xs leading-[1.45] text-[var(--ink)]",
          disabled ? "cursor-not-allowed" : "cursor-pointer"
        )}
      >
        {children}
      </label>
    </div>
  );
}
