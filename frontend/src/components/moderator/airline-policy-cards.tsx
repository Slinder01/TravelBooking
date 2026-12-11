"use client";

import { useState } from "react";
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
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const updatedPolicy: BaggagePolicy = {
      cabinBagAllowanceKg: parseSafeNumber(cabinStr, 7),
      checkedBagAllowanceKg: parseSafeNumber(checkedStr, 23),
      excessBagFeePerKg: parseSafeNumber(excessStr, 20),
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
        <p className="text-xs text-[var(--muted)]">Defines included allowances and excess weight charges applied at checkout.</p>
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
            <label htmlFor="baggage-excess" className="block text-xs font-semibold text-[var(--muted)] mb-1">Excess Fee (USD / kg)</label>
            <input id="baggage-excess" type="number" min={0} max={200} required value={excessStr} onChange={(e) => setExcessStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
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
  const [freeHoursStr, setFreeHoursStr] = useState(String(policy?.freeCancellationHours ?? 24));
  const [refundPctStr, setRefundPctStr] = useState(String(policy?.refundPercentage ?? 80));
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const updatedPolicy: CancellationPolicy = {
      freeCancellationHours: parseSafeNumber(freeHoursStr, 24),
      refundPercentage: parseSafeNumber(refundPctStr, 80),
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

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="border-b border-[var(--rule)] pb-4">
        <h2 className="text-base font-bold text-[var(--ink)]">Cancellation & Refund Terms</h2>
        <p className="text-xs text-[var(--muted)]">Defines the traveler refund eligibility window prior to scheduled departure.</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cancel-hours" className="block text-xs font-semibold text-[var(--muted)] mb-1">Free Cancellation Window (Hours)</label>
            <input id="cancel-hours" type="number" min={0} max={168} required value={freeHoursStr} onChange={(e) => setFreeHoursStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
          <div>
            <label htmlFor="cancel-refund" className="block text-xs font-semibold text-[var(--muted)] mb-1">Refund Percentage (%)</label>
            <input id="cancel-refund" type="number" min={0} max={100} required value={refundPctStr} onChange={(e) => setRefundPctStr(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
          </div>
        </div>
        <div className="pt-2">
          <button type="submit" disabled={isSaving} className="px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
            {isSaving ? "Updating Cancellation..." : "Update Cancellation Terms"}
          </button>
        </div>
      </form>
    </section>
  );
}
