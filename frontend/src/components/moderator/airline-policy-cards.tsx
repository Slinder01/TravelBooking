"use client";

import { useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { EditorialNumberInput } from "@/components/ui/editorial-number-input";
import { EditorialSlider } from "@/components/ui/editorial-slider";
import { KINETIC_EASE, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import {
  ClockIcon,
  CloseIcon,
  LuggageIcon,
  PlusIcon,
  RestartIcon,
} from "@/components/ui/icons";
import { AirlineRecord, BaggagePolicy, CancellationPolicy } from "@/types/flights";
import { updateBaggagePolicy, updateCancellationPolicy } from "@/lib/moderator-airline-api";
import { cn } from "@/lib/utils";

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
    let parsedExtraBagPrice: number | null = null;
    if (trimmedExtraPrice !== "") {
      const numericExtraPrice = Number(trimmedExtraPrice);
      if (!Number.isFinite(numericExtraPrice) || numericExtraPrice <= 0) {
        toast.error("Extra bag price must be greater than 0 EGP", {
          id: "airline-baggage-status",
        });
        return;
      }
      parsedExtraBagPrice = numericExtraPrice;
    }
    setIsSaving(true);
    const updatedPolicy: BaggagePolicy = {
      cabinBagAllowanceKg: parseSafeNumber(cabinStr, 7),
      checkedBagAllowanceKg: parseSafeNumber(checkedStr, 23),
      excessBagFeePerKg: parseSafeNumber(excessStr, 20),
      extraBagPrice: parsedExtraBagPrice,
      maxExtraBagsPerPassenger: parseSafeNumber(maxExtraBagsStr, 2),
    };
    const res = await updateBaggagePolicy(airlineId, updatedPolicy);
    setIsSaving(false);
    if (res.success && res.airline) {
      toast.success("Baggage policy updated", { id: "airline-baggage-status" });
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to update baggage policy", {
        id: "airline-baggage-status",
      });
    }
  };

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="border-b border-[var(--rule)] pb-5 flex items-start gap-3">
        <div className="w-9 h-9 bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center shrink-0 text-[var(--ink)]">
          <LuggageIcon className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
            Baggage Allowance &amp; Extra Bag Pricing
          </h2>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            Defines default weight allowances and extra checked bag charges at checkout. Each extra bag shares the cabin&apos;s maximum bag weight.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="baggage-cabin"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Cabin Baggage (kg)
            </label>
            <EditorialNumberInput
              id="baggage-cabin"
              tone="default"
              controls="stepper"
              suffix="kg"
              min={0}
              max={25}
              required
              value={cabinStr}
              onChange={setCabinStr}
            />
          </div>
          <div>
            <label
              htmlFor="baggage-checked"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Default Checked Bag (kg)
            </label>
            <EditorialNumberInput
              id="baggage-checked"
              tone="default"
              controls="stepper"
              suffix="kg"
              min={0}
              max={50}
              required
              value={checkedStr}
              onChange={setCheckedStr}
            />
          </div>
          <div>
            <label
              htmlFor="baggage-excess"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Excess Weight Fee (EGP / kg)
            </label>
            <EditorialNumberInput
              id="baggage-excess"
              tone="default"
              controls="none"
              prefix="EGP"
              suffix="/ kg"
              min={0}
              max={1000}
              step={5}
              shiftStep={50}
              required
              value={excessStr}
              onChange={setExcessStr}
            />
          </div>
          <div>
            <label
              htmlFor="baggage-extra-price"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Price per Extra Bag (EGP)
            </label>
            <EditorialNumberInput
              id="baggage-extra-price"
              tone="default"
              controls="none"
              prefix="EGP"
              allowDecimal
              min={0.01}
              max={10000}
              step={10}
              shiftStep={100}
              placeholder="e.g. 200"
              value={extraBagPriceStr}
              onChange={setExtraBagPriceStr}
            />
          </div>
          <div>
            <label
              htmlFor="baggage-extra-max"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Max Extra Bags / Passenger
            </label>
            <EditorialNumberInput
              id="baggage-extra-max"
              tone="default"
              controls="stepper"
              min={0}
              max={10}
              value={maxExtraBagsStr}
              onChange={setMaxExtraBagsStr}
            />
          </div>
        </div>

        <p className="text-xs text-[var(--muted)]">
          Travelers can add up to{" "}
          <span className="font-semibold text-[var(--ink)] tabular-nums">
            {parseSafeNumber(maxExtraBagsStr, 0)}
          </span>{" "}
          extra {parseSafeNumber(maxExtraBagsStr, 0) === 1 ? "bag" : "bags"} per passenger at{" "}
          <span className="font-semibold text-[var(--ink)] tabular-nums">
            {extraBagPriceStr.trim() ? `${extraBagPriceStr.trim()} EGP / bag` : "excess-weight pricing"}
          </span>
          , using the booked cabin&apos;s maximum bag weight.
        </p>

        <div className="pt-1">
          <button
            type="submit"
            disabled={isSaving}
            className={cn(
              "inline-flex items-center gap-2 h-11 px-6 bg-[var(--ink)] text-white text-sm font-semibold rounded-full hover:bg-[var(--ink-hover)] disabled:opacity-50 cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            {isSaving && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{isSaving ? "Updating Baggage..." : "Update Baggage Policy"}</span>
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

  const parsedTiers = tiers.map((t) => ({
    id: t.id,
    daysBefore: Math.max(0, Math.round(parseSafeNumber(t.daysBefore, 0))),
    refundPercentage: Math.min(100, Math.max(0, Math.round(parseSafeNumber(t.refundPercentage, 0)))),
  }));

  const hasDuplicateDays =
    new Set(parsedTiers.map((t) => t.daysBefore)).size !== parsedTiers.length;

  const sortedPreviewTiers = [...parsedTiers].sort(
    (a, b) => b.daysBefore - a.daysBefore
  );
  const lowestTierDays =
    sortedPreviewTiers.length > 0
      ? sortedPreviewTiers[sortedPreviewTiers.length - 1].daysBefore
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasDuplicateDays) {
      toast.error("Each refund tier must use a unique days-before-departure threshold", {
        id: "airline-cancel-policy-status",
      });
      return;
    }
    setIsSaving(true);
    const normalizedTiers = sortedPreviewTiers.map((t) => ({
      daysBefore: t.daysBefore,
      hoursBefore: t.daysBefore * 24,
      refundPercentage: t.refundPercentage,
    }));
    const updatedPolicy: CancellationPolicy = {
      freeCancellationHours: parseSafeNumber(freeHoursStr, 24),
      refundPercentage: parseSafeNumber(refundPctStr, 80),
      tiers: normalizedTiers,
    };
    const res = await updateCancellationPolicy(airlineId, updatedPolicy);
    setIsSaving(false);
    if (res.success && res.airline) {
      toast.success("Cancellation terms updated", {
        id: "airline-cancel-policy-status",
      });
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to update cancellation terms", {
        id: "airline-cancel-policy-status",
      });
    }
  };

  const handleAddTier = () => {
    tierIdSeq.current += 1;
    const newId = `tier-${tierIdSeq.current}`;
    const existingDays = new Set(parsedTiers.map((t) => t.daysBefore));
    let suggestedDays = 7;
    for (const candidate of [7, 3, 1, 14, 30, 0]) {
      if (!existingDays.has(candidate)) {
        suggestedDays = candidate;
        break;
      }
    }
    while (existingDays.has(suggestedDays)) {
      suggestedDays += 1;
    }
    const suggestedRefund = suggestedDays >= 7 ? "100" : suggestedDays >= 3 ? "50" : "25";
    setTiers((prev) => [
      ...prev,
      { id: newId, daysBefore: String(suggestedDays), refundPercentage: suggestedRefund },
    ]);
  };

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="border-b border-[var(--rule)] pb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center shrink-0 text-[var(--ink)]">
            <ClockIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
              Cancellation &amp; Refund Terms
            </h2>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              Defines refund windows prior to departure. When tiered rules are set, the highest matching threshold applies; otherwise refund is 0%.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAddTier}
          className={cn(
            "inline-flex items-center gap-1.5 h-9 px-3.5 border border-[var(--rule)] bg-white hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] rounded-full cursor-pointer",
            TACTILE_BUTTON
          )}
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Add Refund Tier</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
          <div>
            <label
              htmlFor="cancel-hours"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Base Cancellation Window (Hours)
            </label>
            <EditorialNumberInput
              id="cancel-hours"
              tone="default"
              controls="stepper"
              suffix="hrs"
              min={0}
              max={720}
              step={6}
              shiftStep={24}
              required
              value={freeHoursStr}
              onChange={setFreeHoursStr}
            />
          </div>
          <div className="space-y-2.5">
            <label
              htmlFor="cancel-refund"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Base Refund Percentage (%)
            </label>
            <EditorialNumberInput
              id="cancel-refund"
              tone="default"
              controls="none"
              suffix="%"
              min={0}
              max={100}
              step={5}
              shiftStep={10}
              required
              value={refundPctStr}
              onChange={setRefundPctStr}
            />
            <EditorialSlider
              min={0}
              max={100}
              step={5}
              value={Math.min(100, Math.max(0, parseSafeNumber(refundPctStr, 0)))}
              onChange={(val) => setRefundPctStr(String(val))}
              formatValue={(v) => `${v}%`}
              ticks={[0, 25, 50, 75, 100]}
              ariaLabel="Base refund percentage"
            />
          </div>
        </div>

        <AnimatePresence initial={false}>
          {tiers.length > 0 && (
            <m.div
              key="tiers-container"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: KINETIC_EASE }}
              className="space-y-4 pt-4 border-t border-[var(--rule)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--ink)]">
                  Tiered Refund Schedule (Overrides Base Rate)
                </span>
                {hasDuplicateDays && (
                  <span className="text-xs font-semibold text-[var(--status-alert)]">
                    Duplicate days threshold — each tier must be unique
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                <AnimatePresence initial={false}>
                  {tiers.map((tier) => (
                    <m.div
                      key={tier.id}
                      layout="position"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: KINETIC_EASE }}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end p-3.5 bg-[var(--panel-gray)]/50 border border-[var(--rule)]"
                    >
                      <div>
                        <label
                          htmlFor={`${tier.id}-days`}
                          className="block text-xs font-semibold text-[var(--muted)] mb-1"
                        >
                          Days Before Departure
                        </label>
                        <EditorialNumberInput
                          id={`${tier.id}-days`}
                          size="sm"
                          tone="default"
                          controls="stepper"
                          suffix="days"
                          min={0}
                          max={365}
                          step={1}
                          required
                          value={tier.daysBefore}
                          onChange={(val) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.id === tier.id ? { ...row, daysBefore: val } : row
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${tier.id}-refund`}
                          className="block text-xs font-semibold text-[var(--muted)] mb-1"
                        >
                          Refund (%)
                        </label>
                        <EditorialNumberInput
                          id={`${tier.id}-refund`}
                          size="sm"
                          tone="default"
                          controls="stepper"
                          suffix="%"
                          min={0}
                          max={100}
                          step={5}
                          shiftStep={10}
                          required
                          value={tier.refundPercentage}
                          onChange={(val) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.id === tier.id ? { ...row, refundPercentage: val } : row
                              )
                            )
                          }
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setTiers((prev) => prev.filter((row) => row.id !== tier.id))
                        }
                        aria-label="Remove refund tier"
                        className={cn(
                          "inline-flex items-center justify-center gap-1 h-9 px-3 bg-white border border-[var(--rule)] text-xs font-semibold text-[var(--status-alert)] hover:border-[var(--status-alert)] cursor-pointer",
                          TACTILE_BUTTON
                        )}
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </m.div>
                  ))}
                </AnimatePresence>
              </div>

              {/* Live Resolved Policy Preview (FLT-09) */}
              <div className="p-4 bg-[var(--panel-gray)] border border-[var(--rule)] space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                  Resolved Traveler Refund Preview
                </p>
                <div className="flex flex-wrap gap-2 tabular-nums">
                  {sortedPreviewTiers.map((t) => (
                    <span
                      key={t.id}
                      className="px-2.5 py-1 text-xs font-semibold bg-white border border-[var(--rule)] text-[var(--ink)]"
                    >
                      {t.daysBefore}+ {t.daysBefore === 1 ? "day" : "days"} → {t.refundPercentage}% refund
                    </span>
                  ))}
                  {lowestTierDays !== null && lowestTierDays > 0 && (
                    <span className="px-2.5 py-1 text-xs font-semibold bg-white border border-[var(--rule)] text-[var(--muted)]">
                      Under {lowestTierDays} {lowestTierDays === 1 ? "day" : "days"} → 0% refund
                    </span>
                  )}
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>

        <div className="pt-1">
          <button
            type="submit"
            disabled={isSaving || hasDuplicateDays}
            className={cn(
              "inline-flex items-center gap-2 h-11 px-6 bg-[var(--ink)] text-white text-sm font-semibold rounded-full hover:bg-[var(--ink-hover)] disabled:opacity-50 cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            {isSaving && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>
              {isSaving ? "Updating Cancellation..." : "Update Cancellation Terms"}
            </span>
          </button>
        </div>
      </form>
    </section>
  );
}
