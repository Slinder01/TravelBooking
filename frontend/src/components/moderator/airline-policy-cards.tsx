"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { AirlineRecord, BaggagePolicy, CancellationPolicy } from "@/types/flights";
import { updateBaggagePolicy, updateCancellationPolicy } from "@/lib/moderator-airline-api";

function parseSafeNumber(val: string, fallback: number): number {
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
}

export function BaggagePolicyCard({
  airlineId,
  policy,
  onUpdated,
}: {
  airlineId: string;
  policy?: BaggagePolicy;
  onUpdated: (a: AirlineRecord) => void;
}) {
  const [cabinStr, setCabinStr] = useState(String(policy?.cabinBagAllowanceKg ?? 7));
  const [checkedStr, setCheckedStr] = useState(String(policy?.checkedBagAllowanceKg ?? 23));
  const [excessStr, setExcessStr] = useState(String(policy?.excessBagFeePerKg ?? 20));
  const [extraBagPriceStr, setExtraBagPriceStr] = useState(
    policy?.extraBagPrice != null ? String(policy.extraBagPrice) : ""
  );
  const [maxExtraBagsStr, setMaxExtraBagsStr] = useState(
    String(policy?.maxExtraBagsPerPassenger ?? 2)
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedExtraPrice = extraBagPriceStr.trim();
    let parsedExtraBagPrice: number | undefined;
    if (trimmedExtraPrice !== "") {
      const numericExtraPrice = Number(trimmedExtraPrice);
      if (!Number.isFinite(numericExtraPrice) || numericExtraPrice <= 0) {
        toast.error("Extra bag price must be greater than 0 EGP");
        return;
      }
      parsedExtraBagPrice = numericExtraPrice;
    }
    setIsSaving(true);
    const updatedPolicy: BaggagePolicy = {
      cabinBagAllowanceKg: parseSafeNumber(cabinStr, 7),
      checkedBagAllowanceKg: parseSafeNumber(checkedStr, 23),
      excessBagFeePerKg: parseSafeNumber(excessStr, 20),
      ...(parsedExtraBagPrice !== undefined ? { extraBagPrice: parsedExtraBagPrice } : {}),
      maxExtraBagsPerPassenger: parseSafeNumber(maxExtraBagsStr, 2),
    };
    const res = await updateBaggagePolicy(airlineId, updatedPolicy);
    setIsSaving(false);
    if (res.success && res.airline) {
      toast.success("Baggage policy updated successfully");
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to update baggage policy");
    }
  };

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="border-b border-[var(--rule)] pb-4">
        <h2 className="text-base font-bold text-[var(--ink)]">Baggage Allowance & Excess Fee</h2>
        <p className="text-xs text-[var(--muted)]">Defines included allowances and excess baggage charges applied at checkout.</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="baggage-cabin" className="block text-xs font-semibold text-[var(--muted)] mb-1">Cabin Baggage (kg)</label>
            <input id="baggage-cabin" type="number" min={0} max={25} required value={cabinStr} onChange={(e) => setCabinStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
          <div>
            <label htmlFor="baggage-checked" className="block text-xs font-semibold text-[var(--muted)] mb-1">Checked Baggage (kg)</label>
            <input id="baggage-checked" type="number" min={0} max={50} required value={checkedStr} onChange={(e) => setCheckedStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
          <div>
            <label htmlFor="baggage-excess" className="block text-xs font-semibold text-[var(--muted)] mb-1">Excess Fee (EGP / kg)</label>
            <input id="baggage-excess" type="number" min={0} max={1000} required value={excessStr} onChange={(e) => setExcessStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
          <div>
            <label htmlFor="baggage-extra-price" className="block text-xs font-semibold text-[var(--muted)] mb-1">Extra Bag Price (EGP, optional)</label>
            <input id="baggage-extra-price" type="number" min={0.01} step="any" max={10000} placeholder="e.g. 200" value={extraBagPriceStr} onChange={(e) => setExtraBagPriceStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
          <div>
            <label htmlFor="baggage-extra-max" className="block text-xs font-semibold text-[var(--muted)] mb-1">Max Extra Bags / Traveler</label>
            <input id="baggage-extra-max" type="number" min={0} max={10} value={maxExtraBagsStr} onChange={(e) => setMaxExtraBagsStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
        </div>
        <div className="pt-2">
          <button type="submit" disabled={isSaving} className="px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
            {isSaving ? "Updating Baggage..." : "Update Baggage Policy"}
          </button>
        </div>
      </form>
    </section>
  );
}

export function CancellationPolicyCard({
  airlineId,
  policy,
  onUpdated,
}: {
  airlineId: string;
  policy?: CancellationPolicy;
  onUpdated: (a: AirlineRecord) => void;
}) {
  const tierIdSeq = useRef(0);
  const [freeHoursStr, setFreeHoursStr] = useState(String(policy?.freeCancellationHours ?? 24));
  const [refundPctStr, setRefundPctStr] = useState(String(policy?.refundPercentage ?? 80));
  const [tiers, setTiers] = useState(
    () =>
      policy?.tiers?.map((t, i) => ({
        id: `tier-init-${i + 1}`,
        daysBefore: String(t.daysBefore ?? Math.round(t.hoursBefore / 24)),
        refundPercentage: String(t.refundPercentage),
      })) ?? []
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDays = tiers.map((t) => Math.max(0, Math.round(parseSafeNumber(t.daysBefore, 1))));
    if (new Set(parsedDays).size !== parsedDays.length) {
      toast.error("Each refund tier must use a unique days-before-departure threshold");
      return;
    }
    setIsSaving(true);
    const normalizedTiers = tiers
      .map((t) => {
        const daysBefore = Math.max(0, Math.round(parseSafeNumber(t.daysBefore, 1)));
        return {
          daysBefore,
          hoursBefore: daysBefore * 24,
          refundPercentage: parseSafeNumber(t.refundPercentage, 0),
        };
      })
      .sort((a, b) => b.hoursBefore - a.hoursBefore);
    const updatedPolicy: CancellationPolicy = {
      freeCancellationHours: parseSafeNumber(freeHoursStr, 24),
      refundPercentage: parseSafeNumber(refundPctStr, 80),
      ...(normalizedTiers.length > 0 ? { tiers: normalizedTiers } : { tiers: [] }),
    };
    const res = await updateCancellationPolicy(airlineId, updatedPolicy);
    setIsSaving(false);
    if (res.success && res.airline) {
      toast.success("Cancellation terms updated successfully");
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to update cancellation terms");
    }
  };

  const handleAddTier = () => {
    tierIdSeq.current += 1;
    const newId = `tier-${tierIdSeq.current}`;
    setTiers((prev) => [
      ...prev,
      { id: newId, daysBefore: "3", refundPercentage: "50" },
    ]);
  };

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="border-b border-[var(--rule)] pb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[var(--ink)]">Cancellation & Refund Terms</h2>
          <p className="text-xs text-[var(--muted)]">Defines the traveler refund eligibility windows prior to scheduled departure.</p>
        </div>
        <button
          type="button"
          onClick={handleAddTier}
          className="px-3 py-1.5 border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] rounded-full transition-colors cursor-pointer"
        >
          + Add refund tier
        </button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cancel-hours" className="block text-xs font-semibold text-[var(--muted)] mb-1">Base Cancellation Window (Hours)</label>
            <input id="cancel-hours" type="number" min={0} max={720} required value={freeHoursStr} onChange={(e) => setFreeHoursStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
          <div>
            <label htmlFor="cancel-refund" className="block text-xs font-semibold text-[var(--muted)] mb-1">Base Refund Percentage (%)</label>
            <input id="cancel-refund" type="number" min={0} max={100} required value={refundPctStr} onChange={(e) => setRefundPctStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
        </div>
        {tiers.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-[var(--rule)]">
            <div className="text-xs font-semibold text-[var(--ink)]">Tiered Refund Schedule (overrides base rate when set)</div>
            {tiers.map((tier) => (
              <div key={tier.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                <div>
                  <label htmlFor={`${tier.id}-days`} className="block text-[11px] font-semibold text-[var(--muted)] mb-1">Days Before Departure</label>
                  <input
                    id={`${tier.id}-days`}
                    type="number"
                    min={0}
                    max={365}
                    step={1}
                    required
                    value={tier.daysBefore}
                    onChange={(e) =>
                      setTiers((prev) => prev.map((row) => (row.id === tier.id ? { ...row, daysBefore: e.target.value } : row)))
                    }
                    className="w-full h-10 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor={`${tier.id}-refund`} className="block text-[11px] font-semibold text-[var(--muted)] mb-1">Refund (%)</label>
                  <input
                    id={`${tier.id}-refund`}
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={tier.refundPercentage}
                    onChange={(e) =>
                      setTiers((prev) => prev.map((row) => (row.id === tier.id ? { ...row, refundPercentage: e.target.value } : row)))
                    }
                    className="w-full h-10 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTiers((prev) => prev.filter((row) => row.id !== tier.id))}
                  className="h-10 px-3 border border-[var(--rule)] text-xs font-semibold text-[var(--status-alert)] hover:border-[var(--status-alert)] transition-colors cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="pt-2">
          <button type="submit" disabled={isSaving} className="px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
            {isSaving ? "Updating Cancellation..." : "Update Cancellation Terms"}
          </button>
        </div>
      </form>
    </section>
  );
}
