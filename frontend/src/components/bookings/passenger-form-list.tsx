"use client";

import { useId } from "react";
import { BookingPolicySnapshot, PassengerInput } from "@/types/flights";
import { PassengerFieldCard } from "./passenger-form-card";

interface PassengerFormListProps {
  passengers: Array<PassengerInput & { formKey?: string }>;
  policySnapshot?: BookingPolicySnapshot;
  onChange: (index: number, updated: PassengerInput) => void;
  errors: Record<string, string>;
  disabled?: boolean;
}

export function PassengerFormList({
  passengers,
  policySnapshot,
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
          const itemKey =
            p.formKey ||
            `${baseId}-${p.passengerType || "adult"}-${p.passportNumber}-${p.firstName}-${p.lastName}`;
          return (
            <PassengerFieldCard
              key={itemKey}
              index={idx}
              prefix={`${baseId}-p${idx}`}
              passenger={p}
              todayIso={todayIso}
              firstNameError={errors[`${idx}.firstName`]}
              lastNameError={errors[`${idx}.lastName`]}
              passportError={errors[`${idx}.passportNumber`]}
              dobError={errors[`${idx}.dateOfBirth`]}
              policySnapshot={policySnapshot}
              disabled={disabled}
              onChange={onChange}
            />
          );
        })}
      </div>
    </div>
  );
}
