"use client";

import { useId, useState } from "react";
import { m } from "motion/react";
import { CheckIcon, EyeClosedIcon, EyeIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  showChecklist?: boolean;
  hint?: string;
}

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  required,
  minLength,
  placeholder,
  showChecklist = false,
  hint,
}: PasswordFieldProps) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  const rules = [
    { label: "8+ characters", ok: value.length >= 8 },
    { label: "One letter", ok: /[A-Za-z]/.test(value) },
    { label: "One number", ok: /\d/.test(value) },
  ];

  return (
    <div className="block">
      <label
        htmlFor={inputId}
        className="block text-sm font-semibold text-[var(--ink)]"
      >
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={inputId}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          placeholder={placeholder}
          className="block w-full h-12 border border-[var(--rule)] bg-white pl-4 pr-12 text-sm font-normal text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors focus:border-[var(--ink)] rounded-none"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition-[transform,color] duration-150 active:scale-90 cursor-pointer"
        >
          <m.span
            key={visible ? "visible" : "hidden"}
            initial={{ scale: 0.78, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            className="inline-flex"
          >
            {visible ? <EyeClosedIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
          </m.span>
        </button>
      </div>

      {showChecklist && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {rules.map((rule) => (
            <span
              key={rule.label}
              className={cn(
                "inline-flex items-center gap-1.5 text-xs transition-colors",
                rule.ok ? "text-[var(--status-confirmed)] font-medium" : "text-[var(--muted)]"
              )}
            >
              <m.span
                key={`${rule.label}-${rule.ok ? "ok" : "no"}`}
                initial={rule.ok ? { scale: 0.7 } : false}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 20 }}
                className="inline-flex"
              >
                <CheckIcon
                  className={cn(
                    "w-3.5 h-3.5 transition-opacity",
                    rule.ok ? "opacity-100" : "opacity-30"
                  )}
                />
              </m.span>
              <span>{rule.label}</span>
            </span>
          ))}
        </div>
      )}

      {!showChecklist && hint && (
        <span className="mt-2 block text-xs font-normal text-[var(--muted)]">{hint}</span>
      )}
    </div>
  );
}
