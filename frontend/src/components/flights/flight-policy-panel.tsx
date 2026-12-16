"use client";

import { DocumentTextIcon, LuggageIcon } from "@/components/ui/icons";
import { BaggagePolicy, CancellationPolicy } from "@/types/flights";
import { useCurrency } from "@/components/providers/currency-provider";

interface FlightPolicyPanelProps {
  baggagePolicy: BaggagePolicy;
  cancellationPolicy: CancellationPolicy;
}

export function FlightPolicyPanel({
  baggagePolicy,
  cancellationPolicy,
}: FlightPolicyPanelProps) {
  const { formatPrice } = useCurrency();
  return (
    <section
      aria-labelledby="flight-policies-heading"
      className="border-t-2 border-[var(--ink)] pt-8 mt-10 grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 tabular-nums"
    >
      {/* Column 1: Baggage Policy */}
      <div className="flex flex-col">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] flex-shrink-0">
            <LuggageIcon className="w-4 h-4" />
          </div>
          <h2
            id="flight-policies-heading"
            className="text-[17px] font-bold text-[var(--ink)] tracking-[-0.01em]"
          >
            Baggage Allowance
          </h2>
        </div>

        <dl className="space-y-3 text-sm text-[var(--ink)]">
          <div className="flex items-center justify-between py-2 border-b border-[var(--rule)]">
            <dt className="text-[var(--muted)]">Cabin Bag</dt>
            <dd className="font-semibold">{baggagePolicy.cabinBagAllowanceKg} kg included</dd>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[var(--rule)]">
            <dt className="text-[var(--muted)]">Checked Luggage</dt>
            <dd className="font-semibold">{baggagePolicy.checkedBagAllowanceKg} kg included</dd>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[var(--rule)]">
            <dt className="text-[var(--muted)]">
              {baggagePolicy.extraBagPrice != null ? "Extra Checked Bag" : "Excess Baggage Rate"}
            </dt>
            <dd className="font-semibold">
              {baggagePolicy.extraBagPrice != null
                ? `${formatPrice(baggagePolicy.extraBagPrice)} / bag (max ${baggagePolicy.maxExtraBagsPerPassenger ?? 2})`
                : `${formatPrice(baggagePolicy.excessBagFeePerKg)} per kg`}
            </dd>
          </div>
        </dl>
      </div>

      {/* Column 2: Cancellation & Refund Policy */}
      <div className="flex flex-col">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] flex-shrink-0">
            <DocumentTextIcon className="w-4 h-4" />
          </div>
          <h2 className="text-[17px] font-bold text-[var(--ink)] tracking-[-0.01em]">
            Cancellation & Protection
          </h2>
        </div>

        <dl className="space-y-3 text-sm text-[var(--ink)]">
          {cancellationPolicy.tiers && cancellationPolicy.tiers.length > 0 ? (
            [...cancellationPolicy.tiers]
              .sort((a, b) => b.hoursBefore - a.hoursBefore)
              .map((tier) => (
                <div
                  key={tier.hoursBefore}
                  className="flex items-center justify-between py-2 border-b border-[var(--rule)]"
                >
                  <dt className="text-[var(--muted)]">
                    {tier.hoursBefore >= 24 && tier.hoursBefore % 24 === 0
                      ? `${tier.hoursBefore / 24}+ days before departure`
                      : `${tier.hoursBefore}+ hours before departure`}
                  </dt>
                  <dd className="font-semibold">{tier.refundPercentage}% refund</dd>
                </div>
              ))
          ) : (
            <>
              <div className="flex items-center justify-between py-2 border-b border-[var(--rule)]">
                <dt className="text-[var(--muted)]">Free Cancellation Window</dt>
                <dd className="font-semibold">
                  Up to {cancellationPolicy.freeCancellationHours} hours before departure
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[var(--rule)]">
                <dt className="text-[var(--muted)]">Refundable Percentage</dt>
                <dd className="font-semibold">{cancellationPolicy.refundPercentage}% of fare returned</dd>
              </div>
            </>
          )}
          <div className="flex items-center justify-between py-2 border-b border-[var(--rule)]">
            <dt className="text-[var(--muted)]">Standard Protection</dt>
            <dd className="font-semibold text-[var(--status-confirmed)]">Guaranteed carrier terms</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
