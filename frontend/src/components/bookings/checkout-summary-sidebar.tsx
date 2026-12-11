"use client";

import { AnimatePresence, m } from "motion/react";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import {
  AirplaneIcon,
  ArrowRightIcon,
  LuggageIcon,
  MinusIcon,
  PlusIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import {
  BookingPolicySnapshot,
  FlightBookingRecord,
  PopulatedFlightSummary,
} from "@/types/flights";
import { cn, formatCurrency } from "@/lib/utils";

function formatLocalTimeOnly(raw?: string): string {
  if (!raw) return "--:--";
  if (raw.includes("T")) {
    return raw.split("T")[1]?.slice(0, 5) || "--:--";
  }
  return raw.slice(0, 5);
}

function formatReadableDate(rawTime?: string, fallbackDate?: string): string {
  const isoDate =
    rawTime && rawTime.includes("T") ? rawTime.split("T")[0] : fallbackDate;
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || "";
  const [y, month, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, month - 1, d));
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getAirportCityName(iata?: string): string {
  if (!iata) return "";
  const code = iata.trim().toUpperCase();
  return OFFICIAL_AIRPORTS.find((a) => a.iataCode === code)?.city || "";
}

function LegBlock({
  label,
  flight,
}: {
  label: string;
  flight: PopulatedFlightSummary;
}) {
  const depTime = formatLocalTimeOnly(flight.departureTimeLocal);
  const arrTime = formatLocalTimeOnly(flight.arrivalTimeLocal);
  const dateDisplay = formatReadableDate(
    flight.departureTimeLocal,
    flight.departureDateLocal
  );
  const originCity = getAirportCityName(flight.departureAirportIata);
  const destCity = getAirportCityName(flight.arrivalAirportIata);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-[var(--ink)]">{label}</span>
        {dateDisplay && (
          <span className="text-[var(--muted)] font-medium">{dateDisplay}</span>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xl font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
            {depTime}
          </div>
          <div className="text-xs font-semibold text-[var(--ink)] mt-1">
            {flight.departureAirportIata}
            {originCity && (
              <span className="font-normal text-[var(--muted)]"> · {originCity}</span>
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center px-2">
          <div className="relative w-full flex items-center">
            <span className="w-1.5 h-1.5 rounded-full border border-[var(--ink)] bg-white flex-shrink-0" />
            <div className="flex-1 border-t border-dashed border-[var(--ink)]/35 mx-1" />
            <AirplaneIcon className="w-3.5 h-3.5 text-[var(--ink)] rotate-90 flex-shrink-0" />
            <div className="flex-1 border-t border-dashed border-[var(--ink)]/35 mx-1" />
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ink)] flex-shrink-0" />
          </div>
          <span className="text-[11px] text-[var(--muted)] mt-1">Non-stop</span>
        </div>

        <div className="text-right min-w-0">
          <div className="text-xl font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
            {arrTime}
          </div>
          <div className="text-xs font-semibold text-[var(--ink)] mt-1">
            {flight.arrivalAirportIata}
            {destCity && (
              <span className="font-normal text-[var(--muted)]"> · {destCity}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RouteTimetable({
  outbound,
  ret,
}: {
  outbound: PopulatedFlightSummary | null;
  ret: PopulatedFlightSummary | null;
}) {
  if (!outbound) return null;

  return (
    <div className="space-y-4 pb-5 border-b border-[var(--rule)]">
      <LegBlock label="Outbound" flight={outbound} />
      {ret && (
        <div className="pt-4 border-t border-dashed border-[var(--rule)]">
          <LegBlock label="Return" flight={ret} />
        </div>
      )}
    </div>
  );
}

function BaggageSelector({
  extraBaggageKg,
  excessFeePerKg,
  extraBaggageFee,
  disabled,
  onChange,
}: {
  extraBaggageKg: number;
  excessFeePerKg: number;
  extraBaggageFee: number;
  disabled: boolean;
  onChange: (kg: number) => void;
}) {
  const hasExtra = extraBaggageKg > 0;

  return (
    <div className="space-y-3 pb-5 border-b border-[var(--rule)]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[var(--ink)]">
          Extra checked baggage
        </span>
        <span className="text-xs text-[var(--muted)]">
          {formatCurrency(excessFeePerKg)}/kg
        </span>
      </div>

      <div
        className={cn(
          "flex items-center justify-between p-3 border transition-colors duration-200",
          hasExtra
            ? "bg-[var(--status-hold-bg)]/55 border-[var(--terracotta)]/50"
            : "bg-[var(--panel-gray)]/50 border-[var(--rule)]"
        )}
      >
        <div className="flex items-center gap-2.5 text-xs text-[var(--ink)]">
          <LuggageIcon
            className={cn(
              "w-4 h-4 transition-colors",
              hasExtra ? "text-[var(--terracotta)]" : "text-[var(--muted)]"
            )}
          />
          <div>
            <span className="font-bold text-sm">+{extraBaggageKg} kg</span>
            <span className="text-xs text-[var(--muted)] ml-1.5">
              ({formatCurrency(extraBaggageFee)})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <m.button
            type="button"
            aria-label="Decrease extra baggage by 5 kg"
            disabled={extraBaggageKg <= 0 || disabled}
            whileTap={{ scale: 0.9 }}
            onClick={() => onChange(Math.max(0, extraBaggageKg - 5))}
            className="w-9 h-9 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <MinusIcon className="w-3.5 h-3.5" />
          </m.button>
          <m.button
            type="button"
            aria-label="Increase extra baggage by 5 kg"
            disabled={extraBaggageKg >= 40 || disabled}
            whileTap={{ scale: 0.9 }}
            onClick={() => onChange(Math.min(40, extraBaggageKg + 5))}
            className="w-9 h-9 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] flex items-center justify-center text-[var(--ink)] bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <PlusIcon className="w-3.5 h-3.5" />
          </m.button>
        </div>
      </div>
    </div>
  );
}

function PolicyAcceptanceSection({
  policySnapshot,
  acceptPolicies,
  isExpired,
  isSubmitting,
  policyError,
  grandTotal,
  onAcceptPoliciesChange,
  onSubmit,
}: {
  policySnapshot?: BookingPolicySnapshot;
  acceptPolicies: boolean;
  isExpired: boolean;
  isSubmitting: boolean;
  policyError?: string;
  grandTotal: number;
  onAcceptPoliciesChange: (accepted: boolean) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4 pt-1">
      <div className="p-4 bg-[var(--panel-gray)]/55 border border-[var(--rule)] text-xs text-[var(--muted)] space-y-1.5">
        <div className="flex items-center gap-2 font-bold text-[var(--ink)]">
          <ShieldCheckIcon className="w-4 h-4 text-[var(--terracotta)] flex-shrink-0" />
          <span>Included fare terms</span>
        </div>
        <div>
          Free cancellation up to {policySnapshot?.freeCancellationHours ?? 24} hours before departure.
        </div>
        <div>
          {policySnapshot?.refundPercentage ?? 80}% refund eligibility under carrier policy.
        </div>
      </div>

      <div>
        <EditorialCheckbox
          id="checkout-accept-policies"
          checked={acceptPolicies}
          disabled={isExpired}
          hasError={Boolean(policyError)}
          onChange={onAcceptPoliciesChange}
        >
          I accept the airline carriage terms, baggage limits, and cancellation policies.
        </EditorialCheckbox>

        <AnimatePresence initial={false}>
          {policyError && (
            <m.p
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="text-[11px] text-[var(--status-alert)] font-medium mt-2"
            >
              {policyError}
            </m.p>
          )}
        </AnimatePresence>
      </div>

      <m.button
        type="button"
        disabled={isSubmitting || isExpired}
        whileTap={isSubmitting || isExpired ? undefined : { scale: 0.99 }}
        onClick={onSubmit}
        className="w-full h-12 px-6 bg-[var(--ink)] text-white text-sm font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors flex items-center justify-center gap-2 group disabled:opacity-50 disabled:cursor-wait cursor-pointer"
      >
        <span>
          {isSubmitting
            ? "Saving passenger details..."
            : `Continue to payment · ${formatCurrency(grandTotal)}`}
        </span>
        {!isSubmitting && (
          <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        )}
      </m.button>
    </div>
  );
}

interface CheckoutSummarySidebarProps {
  booking: FlightBookingRecord;
  extraBaggageKg: number;
  onExtraBaggageChange: (kg: number) => void;
  acceptPolicies: boolean;
  onAcceptPoliciesChange: (accepted: boolean) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  isExpired: boolean;
  step: "PASSENGERS" | "PAYMENT";
  policyError?: string;
}

export function CheckoutSummarySidebar({
  booking,
  extraBaggageKg,
  onExtraBaggageChange,
  acceptPolicies,
  onAcceptPoliciesChange,
  onSubmit,
  isSubmitting,
  isExpired,
  step,
  policyError,
}: CheckoutSummarySidebarProps) {
  const outbound =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? (booking.flightId as PopulatedFlightSummary)
      : null;
  const ret =
    typeof booking.returnFlightId === "object" && booking.returnFlightId !== null
      ? (booking.returnFlightId as PopulatedFlightSummary)
      : null;

  const basePricePerPerson = booking.priceBreakdown.baseFarePerPassenger;
  const passengerCount = booking.passengerCount;
  const baseTotal = basePricePerPerson * passengerCount;
  const excessFeePerKg = booking.policySnapshot?.excessBagFeePerKg ?? 15;
  const extraBaggageFee = extraBaggageKg * excessFeePerKg;
  const grandTotal = baseTotal + extraBaggageFee;

  const airlineName = outbound?.airlineId?.name || "Premier Carrier";
  const airlineIata =
    outbound?.airlineId?.iataCode || outbound?.flightNumber?.slice(0, 2) || "VO";
  const airlineLogoUrl = outbound?.airlineId?.logoUrl;

  return (
    <aside className="border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white overflow-hidden tabular-nums">
      {/* Midnight Editorial Carrier Header */}
      <div className="bg-[var(--midnight)] text-white p-5 sm:p-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 flex-shrink-0">
            <AirlineLogo
              airlineName={airlineName}
              iataCode={airlineIata}
              logoUrl={airlineLogoUrl}
              className="w-full h-full"
            />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold leading-snug truncate">
              {airlineName}
            </div>
            <div className="text-xs text-white/70 truncate">
              Flight {outbound?.flightNumber || "Scheduled"} · {booking.cabinClass}
            </div>
          </div>
        </div>

        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/10 text-[var(--cloud-blue)] flex-shrink-0">
          {passengerCount} {passengerCount === 1 ? "seat" : "seats"}
        </span>
      </div>

      {/* Main Summary Body */}
      <div className="p-6 space-y-5">
        <RouteTimetable outbound={outbound} ret={ret} />

        <BaggageSelector
          extraBaggageKg={extraBaggageKg}
          excessFeePerKg={excessFeePerKg}
          extraBaggageFee={extraBaggageFee}
          disabled={isExpired || step === "PAYMENT"}
          onChange={onExtraBaggageChange}
        />

        {/* Live Animated Fare Breakdown */}
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span>
              Base fare ({passengerCount} × {formatCurrency(basePricePerPerson)})
            </span>
            <span className="font-semibold text-[var(--ink)]">
              {formatCurrency(baseTotal)}
            </span>
          </div>

          <AnimatePresence initial={false}>
            {extraBaggageKg > 0 && (
              <m.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="flex items-center justify-between text-[var(--muted)] pt-0.5">
                  <span>Extra checked baggage (+{extraBaggageKg} kg)</span>
                  <span className="font-semibold text-[var(--terracotta)]">
                    +{formatCurrency(extraBaggageFee)}
                  </span>
                </div>
              </m.div>
            )}
          </AnimatePresence>

          <div className="flex items-baseline justify-between pt-3 border-t border-[var(--rule)]">
            <span className="text-sm font-bold text-[var(--ink)]">Total fare</span>
            <m.span
              key={grandTotal}
              initial={{ opacity: 0.5, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="text-[22px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]"
            >
              {formatCurrency(grandTotal)}
            </m.span>
          </div>
        </div>

        {step === "PASSENGERS" && (
          <PolicyAcceptanceSection
            policySnapshot={booking.policySnapshot}
            acceptPolicies={acceptPolicies}
            isExpired={isExpired}
            isSubmitting={isSubmitting}
            policyError={policyError}
            grandTotal={grandTotal}
            onAcceptPoliciesChange={onAcceptPoliciesChange}
            onSubmit={onSubmit}
          />
        )}
      </div>
    </aside>
  );
}
