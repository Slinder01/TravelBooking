"use client";

import { useId } from "react";
import { AnimatePresence, m } from "motion/react";
import { CheckIcon } from "@/components/ui/icons";
import { BirthDatePicker } from "@/components/ui/birth-date-picker";
import { PassengerInput } from "@/types/flights";
import { cn } from "@/lib/utils";

interface PassengerFormListProps {
  passengers: Array<PassengerInput & { formKey?: string }>;
  onChange: (index: number, updated: PassengerInput) => void;
  errors: Record<string, string>;
  disabled?: boolean;
}

function FieldError({ message }: { message?: string }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <m.p
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="text-[11px] text-[var(--status-alert)] mt-1.5 font-medium"
        >
          {message}
        </m.p>
      )}
    </AnimatePresence>
  );
}

export function PassengerFormList({
  passengers,
  onChange,
  errors,
  disabled = false,
}: PassengerFormListProps) {
  const baseId = useId();
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold text-[var(--ink)] leading-tight tracking-[-0.02em]">
            Passenger details
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Enter names and passport numbers exactly as shown on official travel documents.
          </p>
        </div>
        <span className="text-xs font-semibold px-3 py-1 bg-[var(--panel-gray)] text-[var(--ink)] rounded-full tabular-nums">
          {passengers.length} {passengers.length === 1 ? "traveler" : "travelers"}
        </span>
      </div>

      <div className="space-y-6">
        {passengers.map((p, idx) => {
          const prefix = `${baseId}-p${idx}`;
          const itemKey = p.formKey || `traveler-key-${p.passportNumber || idx}`;
          const errFirst = errors[`${idx}.firstName`];
          const errLast = errors[`${idx}.lastName`];
          const errPassport = errors[`${idx}.passportNumber`];
          const errDob = errors[`${idx}.dateOfBirth`];

          const isComplete =
            Boolean(p.firstName.trim()) &&
            Boolean(p.lastName.trim()) &&
            Boolean(p.passportNumber.trim()) &&
            Boolean(p.dateOfBirth) &&
            !errFirst &&
            !errLast &&
            !errPassport &&
            !errDob;

          return (
            <fieldset
              key={itemKey}
              disabled={disabled}
              className="border border-[var(--rule)] focus-within:border-[var(--ink)] rounded-none rounded-br-[25px] p-6 sm:p-8 bg-white transition-colors duration-200 space-y-6"
            >
              {/* Single Clean Traveler Header */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--rule)]">
                <legend className="flex items-center gap-3 text-base font-bold text-[var(--ink)] tracking-[-0.01em]">
                  <span
                    className={cn(
                      "w-7 h-7 rounded-full text-xs flex items-center justify-center font-bold transition-colors duration-200 tabular-nums",
                      isComplete
                        ? "bg-[var(--status-confirmed)] text-white"
                        : "bg-[var(--ink)] text-white"
                    )}
                  >
                    {isComplete ? <CheckIcon className="w-3.5 h-3.5" /> : idx + 1}
                  </span>
                  <span>Traveler {idx + 1}</span>
                  {idx === 0 && (
                    <span className="text-[11px] font-semibold text-[var(--terracotta)] bg-[var(--status-hold-bg)] border border-[var(--terracotta)]/35 px-2.5 py-0.5 rounded-full">
                      Lead passenger
                    </span>
                  )}
                </legend>

                <span
                  className={cn(
                    "text-xs font-semibold transition-colors duration-200",
                    isComplete ? "text-[var(--status-confirmed)]" : "text-[var(--muted)]"
                  )}
                >
                  {isComplete ? "Ready" : "Required fields"}
                </span>
              </div>

              {/* Structured Editorial Input Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-5">
                <div>
                  <label
                    htmlFor={`${prefix}-first`}
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    First name <span className="text-[var(--status-alert)]">*</span>
                  </label>
                  <input
                    id={`${prefix}-first`}
                    data-field-key={`${idx}.firstName`}
                    type="text"
                    required
                    autoComplete="given-name"
                    value={p.firstName}
                    placeholder="Mariam"
                    onChange={(e) => onChange(idx, { ...p, firstName: e.target.value })}
                    className={cn(
                      "w-full h-12 px-4 text-sm border rounded-none text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors duration-150",
                      errFirst
                        ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)]/40 focus:bg-white"
                        : "border-[var(--rule)] bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 focus:bg-white focus:border-[var(--ink)]"
                    )}
                  />
                  <FieldError message={errFirst} />
                </div>

                <div>
                  <label
                    htmlFor={`${prefix}-last`}
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    Last name <span className="text-[var(--status-alert)]">*</span>
                  </label>
                  <input
                    id={`${prefix}-last`}
                    data-field-key={`${idx}.lastName`}
                    type="text"
                    required
                    autoComplete="family-name"
                    value={p.lastName}
                    placeholder="Hassan"
                    onChange={(e) => onChange(idx, { ...p, lastName: e.target.value })}
                    className={cn(
                      "w-full h-12 px-4 text-sm border rounded-none text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors duration-150",
                      errLast
                        ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)]/40 focus:bg-white"
                        : "border-[var(--rule)] bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 focus:bg-white focus:border-[var(--ink)]"
                    )}
                  />
                  <FieldError message={errLast} />
                </div>

                <div>
                  <label
                    htmlFor={`${prefix}-passport`}
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    Passport number <span className="text-[var(--status-alert)]">*</span>
                  </label>
                  <input
                    id={`${prefix}-passport`}
                    data-field-key={`${idx}.passportNumber`}
                    type="text"
                    required
                    value={p.passportNumber}
                    placeholder="A12345678"
                    onChange={(e) =>
                      onChange(idx, {
                        ...p,
                        passportNumber: e.target.value.toUpperCase().trim(),
                      })
                    }
                    className={cn(
                      "w-full h-12 px-4 text-sm tracking-[0.04em] border rounded-none text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors duration-150 tabular-nums",
                      errPassport
                        ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)]/40 focus:bg-white"
                        : "border-[var(--rule)] bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 focus:bg-white focus:border-[var(--ink)]"
                    )}
                  />
                  <FieldError message={errPassport} />
                </div>

                <div>
                  <label
                    htmlFor={`${prefix}-dob`}
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    Date of birth <span className="text-[var(--status-alert)]">*</span>
                  </label>
                  <div data-field-key={`${idx}.dateOfBirth`}>
                    <BirthDatePicker
                      id={`${prefix}-dob`}
                      value={p.dateOfBirth}
                      maxDate={todayIso}
                      disabled={disabled}
                      hasError={Boolean(errDob)}
                      onChange={(dateOfBirth) => onChange(idx, { ...p, dateOfBirth })}
                    />
                  </div>
                  <FieldError message={errDob} />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${prefix}-nat`}
                    className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
                  >
                    Nationality <span className="font-normal text-[var(--muted)]">(optional)</span>
                  </label>
                  <input
                    id={`${prefix}-nat`}
                    type="text"
                    autoComplete="country-name"
                    value={p.nationality || ""}
                    placeholder="Egyptian, Emirati, British..."
                    onChange={(e) => onChange(idx, { ...p, nationality: e.target.value })}
                    className="w-full h-12 px-4 text-sm border border-[var(--rule)] bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 focus:bg-white focus:border-[var(--ink)] rounded-none text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors duration-150"
                  />
                </div>
              </div>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
