"use client";

import { AnimatePresence, m } from "motion/react";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import {
  AirplaneIcon,
  ArrowRightIcon,
  DocumentTextIcon,
  LuggageIcon,
} from "@/components/ui/icons";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import {
  BookingPolicySnapshot,
  FlightBookingRecord,
  PassengerInput,
  PopulatedFlightSummary,
} from "@/types/flights";
import { useCurrency } from "@/components/providers/currency-provider";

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

function BaggageAllocationSummary({
  passengers,
  usePerBag,
  extraBagPrice,
  excessFeePerKg,
  extraBagsCount,
  extraBaggageKg,
  extraBaggageFee,
}: {
  passengers: PassengerInput[];
  usePerBag: boolean;
  extraBagPrice: number;
  excessFeePerKg: number;
  extraBagsCount: number;
  extraBaggageKg: number;
  extraBaggageFee: number;
}) {
  const { formatPrice } = useCurrency();
  const hasExtra = usePerBag ? extraBagsCount > 0 : extraBaggageKg > 0;
  const passengersWithExtras = passengers
    .map((p, idx) => ({
      idx,
      name:
        [p.firstName?.trim(), p.lastName?.trim()].filter(Boolean).join(" ") ||
        `Traveler ${idx + 1}`,
      bags: p.extraBagsCount ?? 0,
      kg: p.extraBaggageKg ?? 0,
    }))
    .filter((item) => (usePerBag ? item.bags > 0 : item.kg > 0));

  return (
    <div className="space-y-2.5 pb-5 border-b border-[var(--rule)]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[var(--ink)]">
          Extra checked baggage
        </span>
        <span className="text-xs text-[var(--muted)]">
          {usePerBag
            ? `${formatPrice(extraBagPrice)}/bag`
            : `${formatPrice(excessFeePerKg)}/kg`}
        </span>
      </div>

      {hasExtra ? (
        <div className="p-3 bg-[var(--status-hold-bg)]/55 border border-[var(--terracotta)]/50 space-y-1.5 text-xs">
          {passengersWithExtras.map((item) => (
            <div
              key={`${item.idx}-${item.name}`}
              className="flex items-center justify-between gap-2 text-[var(--ink)]"
            >
              <span className="truncate font-medium">{item.name}</span>
              <span className="font-bold tabular-nums flex-shrink-0">
                {usePerBag
                  ? `+${item.bags} ${item.bags === 1 ? "bag" : "bags"}`
                  : `+${item.kg} kg`}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-1.5 border-t border-[var(--terracotta)]/25 font-bold text-[var(--terracotta)]">
            <span>Baggage total</span>
            <span>+{formatPrice(extraBaggageFee)}</span>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 p-3 bg-[var(--panel-gray)]/50 border border-[var(--rule)] text-xs text-[var(--muted)]">
          <LuggageIcon className="w-4 h-4 flex-shrink-0" />
          <span>Included allowance only. Add extra bags per traveler on the left.</span>
        </div>
      )}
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
  const { formatPrice } = useCurrency();
  return (
    <div className="space-y-4 pt-1">
      <div className="p-4 bg-[var(--panel-gray)]/55 border border-[var(--rule)] text-xs text-[var(--muted)] space-y-1.5">
        <div className="flex items-center gap-2 font-bold text-[var(--ink)]">
          <DocumentTextIcon className="w-4 h-4 text-[var(--terracotta)] flex-shrink-0" />
          <span>Included fare terms</span>
        </div>
        {policySnapshot?.tiers && policySnapshot.tiers.length > 0 ? (
          [...policySnapshot.tiers]
            .sort((a, b) => b.hoursBefore - a.hoursBefore)
            .map((tier) => (
              <div key={tier.hoursBefore}>
                {tier.hoursBefore >= 24 && tier.hoursBefore % 24 === 0
                  ? `${tier.hoursBefore / 24}+ days before departure: `
                  : `${tier.hoursBefore}+ hours before departure: `}
                <span className="font-semibold text-[var(--ink)]">
                  {tier.refundPercentage}% refund
                </span>
              </div>
            ))
        ) : (
          <>
            <div>
              Free cancellation up to {policySnapshot?.freeCancellationHours ?? 24} hours before departure.
            </div>
            <div>
              {policySnapshot?.refundPercentage ?? 80}% refund eligibility under carrier policy.
            </div>
          </>
        )}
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
            : `Continue to seats · ${formatPrice(grandTotal)}`}
        </span>
        {!isSubmitting && (
          <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        )}
      </m.button>
    </div>
  );
}

interface ComputedCheckoutPricing {
  outbound: PopulatedFlightSummary | null;
  ret: PopulatedFlightSummary | null;
  basePricePerPerson: number;
  passengerCount: number;
  infantCount: number;
  infantFarePerPerson: number;
  infantTotal: number;
  seatedTotal: number;
  usePerBag: boolean;
  extraBagPrice: number;
  maxExtraBags: number;
  excessFeePerKg: number;
  extraBaggageFee: number;
  grandTotal: number;
  airlineName: string;
  airlineIata: string;
  airlineLogoUrl?: string;
}

function computeCheckoutPricing(
  booking: FlightBookingRecord,
  extraBaggageKg: number,
  extraBagsCount: number
): ComputedCheckoutPricing {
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
  const infantCount = booking.infantCount ?? booking.priceBreakdown.infantCount ?? 0;
  const infantFarePerPerson =
    booking.priceBreakdown.infantFarePerPassenger ??
    Math.round(basePricePerPerson * 0.1 * 100) / 100;
  const infantTotal =
    booking.priceBreakdown.infantTotal ??
    Math.round(infantFarePerPerson * infantCount * 100) / 100;
  const seatedTotal = Math.round(basePricePerPerson * passengerCount * 100) / 100;
  const baseTotal = Math.round((seatedTotal + infantTotal) * 100) / 100;
  const usePerBag = booking.policySnapshot?.extraBagPrice != null;
  const extraBagPrice = booking.policySnapshot?.extraBagPrice ?? 0;
  const maxExtraBags =
    (booking.policySnapshot?.maxExtraBagsPerPassenger ?? 2) * passengerCount;
  const excessFeePerKg = booking.policySnapshot?.excessBagFeePerKg ?? 15;
  const extraBaggageFee = usePerBag
    ? extraBagsCount * extraBagPrice
    : extraBaggageKg * excessFeePerKg;

  return {
    outbound,
    ret,
    basePricePerPerson,
    passengerCount,
    infantCount,
    infantFarePerPerson,
    infantTotal,
    seatedTotal,
    usePerBag,
    extraBagPrice,
    maxExtraBags,
    excessFeePerKg,
    extraBaggageFee,
    grandTotal: baseTotal + extraBaggageFee,
    airlineName: outbound?.airlineId?.name || "Premier Carrier",
    airlineIata:
      outbound?.airlineId?.iataCode || outbound?.flightNumber?.slice(0, 2) || "VO",
    airlineLogoUrl: outbound?.airlineId?.logoUrl,
  };
}

function SidebarCarrierHeader({
  airlineName,
  airlineIata,
  airlineLogoUrl,
  flightNumber,
  cabinClass,
  passengerCount,
  infantCount,
}: {
  airlineName: string;
  airlineIata: string;
  airlineLogoUrl?: string;
  flightNumber?: string;
  cabinClass: string;
  passengerCount: number;
  infantCount: number;
}) {
  return (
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
            Flight {flightNumber || "Scheduled"} · {cabinClass}
          </div>
        </div>
      </div>

      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/10 text-[var(--cloud-blue)] flex-shrink-0">
        {passengerCount} {passengerCount === 1 ? "seat" : "seats"}
        {infantCount > 0 ? ` + ${infantCount} infant` : ""}
      </span>
    </div>
  );
}

function FareBreakdownSection({
  pricing,
  extraBaggageKg,
  extraBagsCount,
}: {
  pricing: ComputedCheckoutPricing;
  extraBaggageKg: number;
  extraBagsCount: number;
}) {
  const { formatPrice } = useCurrency();
  const hasExtraBaggage = pricing.usePerBag ? extraBagsCount > 0 : extraBaggageKg > 0;

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between text-[var(--muted)]">
        <span>
          Seated fare ({pricing.passengerCount} × {formatPrice(pricing.basePricePerPerson)})
        </span>
        <span className="font-semibold text-[var(--ink)]">
          {formatPrice(pricing.seatedTotal)}
        </span>
      </div>

      {pricing.infantCount > 0 && (
        <div className="flex items-center justify-between text-[var(--muted)]">
          <span>
            Infant lap fare ({pricing.infantCount} × 10% = {formatPrice(pricing.infantFarePerPerson)})
          </span>
          <span className="font-semibold text-[var(--ink)]">
            {formatPrice(pricing.infantTotal)}
          </span>
        </div>
      )}

      <AnimatePresence initial={false}>
        {hasExtraBaggage && (
          <m.div
            layout
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between text-[var(--muted)] pt-0.5">
              <span>
                {pricing.usePerBag
                  ? `Extra checked bags (+${extraBagsCount})`
                  : `Extra checked baggage (+${extraBaggageKg} kg)`}
              </span>
              <span className="font-semibold text-[var(--terracotta)]">
                +{formatPrice(pricing.extraBaggageFee)}
              </span>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <div className="flex items-baseline justify-between pt-3 border-t border-[var(--rule)]">
        <span className="text-sm font-bold text-[var(--ink)]">Total fare</span>
        <m.span
          key={pricing.grandTotal}
          initial={{ opacity: 0.5, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="text-[22px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]"
        >
          {formatPrice(pricing.grandTotal)}
        </m.span>
      </div>
    </div>
  );
}

interface CheckoutSummarySidebarProps {
  booking: FlightBookingRecord;
  passengers: PassengerInput[];
  extraBaggageKg: number;
  extraBagsCount?: number;
  acceptPolicies: boolean;
  onAcceptPoliciesChange: (accepted: boolean) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  isExpired: boolean;
  step: "PASSENGERS" | "SEATS" | "PAYMENT";
  policyError?: string;
}

export function CheckoutSummarySidebar({
  booking,
  passengers,
  extraBaggageKg,
  extraBagsCount = 0,
  acceptPolicies,
  onAcceptPoliciesChange,
  onSubmit,
  isSubmitting,
  isExpired,
  step,
  policyError,
}: CheckoutSummarySidebarProps) {
  const pricing = computeCheckoutPricing(booking, extraBaggageKg, extraBagsCount);

  return (
    <aside className="border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white overflow-hidden tabular-nums">
      <SidebarCarrierHeader
        airlineName={pricing.airlineName}
        airlineIata={pricing.airlineIata}
        airlineLogoUrl={pricing.airlineLogoUrl}
        flightNumber={pricing.outbound?.flightNumber}
        cabinClass={booking.cabinClass}
        passengerCount={pricing.passengerCount}
        infantCount={pricing.infantCount}
      />

      <div className="p-6 space-y-5">
        <RouteTimetable outbound={pricing.outbound} ret={pricing.ret} />

        <BaggageAllocationSummary
          passengers={passengers}
          usePerBag={pricing.usePerBag}
          extraBagPrice={pricing.extraBagPrice}
          excessFeePerKg={pricing.excessFeePerKg}
          extraBagsCount={extraBagsCount}
          extraBaggageKg={extraBaggageKg}
          extraBaggageFee={pricing.extraBaggageFee}
        />

        <FareBreakdownSection
          pricing={pricing}
          extraBaggageKg={extraBaggageKg}
          extraBagsCount={extraBagsCount}
        />

        {step === "PASSENGERS" && (
          <PolicyAcceptanceSection
            policySnapshot={booking.policySnapshot}
            acceptPolicies={acceptPolicies}
            isExpired={isExpired}
            isSubmitting={isSubmitting}
            policyError={policyError}
            grandTotal={pricing.grandTotal}
            onAcceptPoliciesChange={onAcceptPoliciesChange}
            onSubmit={onSubmit}
          />
        )}
      </div>
    </aside>
  );
}
