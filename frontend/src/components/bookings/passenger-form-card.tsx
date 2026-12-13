"use client";

import { AnimatePresence, m } from "motion/react";
import {
  CheckIcon,
  ChildPassengerIcon,
  InfantCareIcon,
  LuggageIcon,
  MinusIcon,
  PlusIcon,
  UserIcon,
} from "@/components/ui/icons";
import { BirthDatePicker } from "@/components/ui/birth-date-picker";
import { useCurrency } from "@/components/providers/currency-provider";
import { BookingPolicySnapshot, PassengerInput } from "@/types/flights";
import { cn } from "@/lib/utils";

function computeBaggageView(
  passenger: PassengerInput,
  policySnapshot?: BookingPolicySnapshot
) {
  const usePerBag = policySnapshot?.extraBagPrice != null;
  const extraBagPrice = policySnapshot?.extraBagPrice ?? 0;
  const maxExtraBagsPerPax = policySnapshot?.maxExtraBagsPerPassenger ?? 2;
  const excessFeePerKg = policySnapshot?.excessBagFeePerKg ?? 15;
  const paxBags = passenger.extraBagsCount ?? 0;
  const paxKg = passenger.extraBaggageKg ?? 0;

  return {
    usePerBag,
    paxFee: usePerBag ? paxBags * extraBagPrice : paxKg * excessFeePerKg,
    hasExtra: usePerBag ? paxBags > 0 : paxKg > 0,
    canDecrease: usePerBag ? paxBags > 0 : paxKg > 0,
    canIncrease: usePerBag ? paxBags < maxExtraBagsPerPax : paxKg < 40,
    quantityLabel: usePerBag
      ? `+${paxBags} ${paxBags === 1 ? "bag" : "bags"}`
      : `+${paxKg} kg`,
    rateSummary: { usePerBag, extraBagPrice, maxExtraBagsPerPax, excessFeePerKg },
    nextValue: (delta: -1 | 1): PassengerInput =>
      usePerBag
        ? {
            ...passenger,
            extraBagsCount: Math.max(0, Math.min(maxExtraBagsPerPax, paxBags + delta)),
          }
        : {
            ...passenger,
            extraBaggageKg: Math.max(0, Math.min(40, paxKg + delta * 5)),
          },
  };
}

function isPassengerCardComplete(
  passenger: PassengerInput,
  firstNameError?: string,
  lastNameError?: string,
  passportError?: string,
  dobError?: string
): boolean {
  return (
    Boolean(passenger.firstName.trim()) &&
    Boolean(passenger.lastName.trim()) &&
    Boolean(passenger.passportNumber.trim()) &&
    Boolean(passenger.dateOfBirth) &&
    !firstNameError &&
    !lastNameError &&
    !passportError &&
    !dobError
  );
}

function getInputToneClass(err?: string): string {
  return err
    ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)]/40 focus:bg-white"
    : "border-[var(--rule)] bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 focus:bg-white focus:border-[var(--ink)]";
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

function PassengerTypePill({ type }: { type?: PassengerInput["passengerType"] }) {
  let icon = <UserIcon className="w-3 h-3" />;
  let label = "Adult (12+)";
  if (type === "infant") {
    icon = <InfantCareIcon className="w-3 h-3" />;
    label = "Infant (<2)";
  } else if (type === "child") {
    icon = <ChildPassengerIcon className="w-3 h-3" />;
    label = "Child (2–11)";
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--muted)] bg-[var(--panel-gray)] border border-[var(--rule)] px-2.5 py-0.5 rounded-full">
      {icon}
      <span>{label}</span>
    </span>
  );
}

function PassengerCardHeader({
  index,
  passengerType,
  isComplete,
}: {
  index: number;
  passengerType?: PassengerInput["passengerType"];
  isComplete: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--rule)]">
      <legend className="flex items-center gap-3 text-base font-bold text-[var(--ink)] tracking-[-0.01em]">
        <m.span
          key={isComplete ? "complete" : "pending"}
          initial={isComplete ? { scale: 0.72 } : false}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 20 }}
          className={cn(
            "w-7 h-7 rounded-full text-xs flex items-center justify-center font-bold transition-colors duration-200 tabular-nums",
            isComplete
              ? "bg-[var(--status-confirmed)] text-white"
              : "bg-[var(--ink)] text-white"
          )}
        >
          {isComplete ? <CheckIcon className="w-3.5 h-3.5" /> : index + 1}
        </m.span>
        <span>Traveler {index + 1}</span>
        <PassengerTypePill type={passengerType} />
        {index === 0 && (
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
  );
}

function PassengerBaggageControl({
  index,
  passenger,
  policySnapshot,
  disabled,
  onChange,
}: {
  index: number;
  passenger: PassengerInput;
  policySnapshot?: BookingPolicySnapshot;
  disabled: boolean;
  onChange: (index: number, updated: PassengerInput) => void;
}) {
  const { formatPrice } = useCurrency();

  if (passenger.passengerType === "infant") {
    return (
      <div className="sm:col-span-2 pt-3 border-t border-[var(--rule)]">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-[var(--panel-gray)]/45 border border-[var(--rule)] text-xs text-[var(--muted)]">
          <LuggageIcon className="w-4 h-4 flex-shrink-0" />
          <span>Lap infant — no separate extra checked baggage allowance.</span>
        </div>
      </div>
    );
  }

  const view = computeBaggageView(passenger, policySnapshot);
  const unitNoun = view.rateSummary.usePerBag ? "bags" : "baggage kg";
  const rateText = view.rateSummary.usePerBag
    ? `${formatPrice(view.rateSummary.extraBagPrice)} / bag (max ${view.rateSummary.maxExtraBagsPerPax})`
    : `${formatPrice(view.rateSummary.excessFeePerKg)} / kg`;

  return (
    <div className="sm:col-span-2 pt-3 border-t border-[var(--rule)]">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--ink)]">
            Extra checked baggage for Traveler {index + 1}
          </span>
          <span className="text-[var(--muted)] tabular-nums">{rateText}</span>
        </div>
        <div
          className={cn(
            "flex items-center justify-between px-3.5 py-2.5 border transition-colors duration-200 tabular-nums",
            view.hasExtra
              ? "bg-[var(--status-hold-bg)]/55 border-[var(--terracotta)]/50"
              : "bg-[var(--panel-gray)]/45 border-[var(--rule)]"
          )}
        >
          <div className="flex items-center gap-2.5 text-xs text-[var(--ink)]">
            <LuggageIcon
              className={cn(
                "w-4 h-4 transition-colors",
                view.hasExtra ? "text-[var(--terracotta)]" : "text-[var(--muted)]"
              )}
            />
            <div>
              <span className="font-bold text-sm">{view.quantityLabel}</span>
              <span className="text-xs text-[var(--muted)] ml-1.5">
                ({formatPrice(view.paxFee)})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <m.button
              type="button"
              aria-label={`Decrease extra ${unitNoun} for Traveler ${index + 1}`}
              disabled={disabled || !view.canDecrease}
              whileTap={{ scale: 0.9 }}
              onClick={() => onChange(index, view.nextValue(-1))}
              className="w-9 h-9 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <MinusIcon className="w-3.5 h-3.5" />
            </m.button>
            <m.button
              type="button"
              aria-label={`Increase extra ${unitNoun} for Traveler ${index + 1}`}
              disabled={disabled || !view.canIncrease}
              whileTap={{ scale: 0.9 }}
              onClick={() => onChange(index, view.nextValue(1))}
              className="w-9 h-9 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
            </m.button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PassengerFieldCard({
  index,
  prefix,
  passenger,
  todayIso,
  firstNameError,
  lastNameError,
  passportError,
  dobError,
  policySnapshot,
  disabled,
  onChange,
}: {
  index: number;
  prefix: string;
  passenger: PassengerInput;
  todayIso: string;
  firstNameError?: string;
  lastNameError?: string;
  passportError?: string;
  dobError?: string;
  policySnapshot?: BookingPolicySnapshot;
  disabled: boolean;
  onChange: (index: number, updated: PassengerInput) => void;
}) {
  const isComplete = isPassengerCardComplete(
    passenger,
    firstNameError,
    lastNameError,
    passportError,
    dobError
  );

  const inputBase =
    "w-full h-12 px-4 text-sm border rounded-none text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors duration-150";

  return (
    <fieldset
      disabled={disabled}
      className="border border-[var(--rule)] focus-within:border-[var(--ink)] rounded-none rounded-br-[25px] p-6 sm:p-8 bg-white transition-colors duration-200 space-y-6"
    >
      <PassengerCardHeader
        index={index}
        passengerType={passenger.passengerType}
        isComplete={isComplete}
      />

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
            data-field-key={`${index}.firstName`}
            type="text"
            required
            autoComplete="given-name"
            value={passenger.firstName}
            placeholder="Mariam"
            onChange={(e) => onChange(index, { ...passenger, firstName: e.target.value })}
            className={cn(inputBase, getInputToneClass(firstNameError))}
          />
          <FieldError message={firstNameError} />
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
            data-field-key={`${index}.lastName`}
            type="text"
            required
            autoComplete="family-name"
            value={passenger.lastName}
            placeholder="Hassan"
            onChange={(e) => onChange(index, { ...passenger, lastName: e.target.value })}
            className={cn(inputBase, getInputToneClass(lastNameError))}
          />
          <FieldError message={lastNameError} />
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
            data-field-key={`${index}.passportNumber`}
            type="text"
            required
            value={passenger.passportNumber}
            placeholder="A12345678"
            onChange={(e) =>
              onChange(index, {
                ...passenger,
                passportNumber: e.target.value.toUpperCase().trim(),
              })
            }
            className={cn(
              inputBase,
              "tracking-[0.04em] tabular-nums",
              getInputToneClass(passportError)
            )}
          />
          <FieldError message={passportError} />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-dob`}
            className="block text-xs font-semibold text-[var(--ink)] mb-1.5"
          >
            Date of birth <span className="text-[var(--status-alert)]">*</span>
          </label>
          <div data-field-key={`${index}.dateOfBirth`}>
            <BirthDatePicker
              id={`${prefix}-dob`}
              value={passenger.dateOfBirth}
              maxDate={todayIso}
              disabled={disabled}
              hasError={Boolean(dobError)}
              onChange={(dateOfBirth) => onChange(index, { ...passenger, dateOfBirth })}
            />
          </div>
          <FieldError message={dobError} />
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
            value={passenger.nationality || ""}
            placeholder="Egyptian, Emirati, British..."
            onChange={(e) => onChange(index, { ...passenger, nationality: e.target.value })}
            className="w-full h-12 px-4 text-sm border border-[var(--rule)] bg-[var(--panel-gray)]/35 hover:bg-[var(--panel-gray)]/55 focus:bg-white focus:border-[var(--ink)] rounded-none text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors duration-150"
          />
        </div>

        <PassengerBaggageControl
          index={index}
          passenger={passenger}
          policySnapshot={policySnapshot}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
    </fieldset>
  );
}
