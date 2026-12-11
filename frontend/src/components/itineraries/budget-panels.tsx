"use client";

import { useEffect, useState } from "react";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import { itinerariesApi } from "@/lib/itineraries-api";
import { formatMoney } from "@/lib/itinerary-format";
import { orderCurrencies, useCurrencies } from "@/lib/use-currencies";
import { cn } from "@/lib/utils";
import { BUDGET_CATEGORIES, BUDGET_CATEGORY_LABELS, type BudgetSummary, type TransportCost } from "@/types/itineraries";
import { CurrencyInput, type RunAction } from "./day-card";
import { btnOutline, btnPrimary, inputClass, labelClass, Notice } from "./itinerary-ui";

/** ITN-14 / ITN-18: totals converted to the chosen display currency by the backend (FXRatesAPI). */
export function BudgetSummaryPanel({
  itineraryId,
  version,
  defaultCurrency = "USD",
}: {
  itineraryId: string;
  version: number;
  defaultCurrency?: string;
}) {
  const [currency, setCurrency] = useState(defaultCurrency);
  const currencyOptions = orderCurrencies(useCurrencies(), currency);
  // `key` identifies the request a result belongs to; loading = no result yet for the current request.
  const requestKey = `${itineraryId}|${currency}|${version}`;
  const [state, setState] = useState<{ key?: string; data?: BudgetSummary; error?: string }>({});

  useEffect(() => {
    let cancelled = false;
    itinerariesApi
      .budgetSummary(itineraryId, currency)
      .then((data) => !cancelled && setState({ key: requestKey, data }))
      .catch((err) => !cancelled && setState((s) => ({ key: requestKey, data: s.data, error: err instanceof Error ? err.message : "Could not load the budget." })));
    return () => {
      cancelled = true;
    };
  }, [itineraryId, currency, version, requestKey]);

  const loading = state.key !== requestKey;
  const error = loading ? undefined : state.error;
  const data = error ? undefined : state.data;
  const cities = data ? Object.entries(data.byCity) : [];

  return (
    <section className="border border-[var(--ink)] bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--rule)] px-5 py-4">
        <h2 className="text-[22px] font-bold leading-none tracking-[-0.01em]">Trip budget</h2>
        <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
          Show in
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="h-9 border border-[var(--rule)] bg-white px-2 text-sm font-semibold text-[var(--ink)] outline-none focus:border-[var(--ink)] tabular-nums"
          >
            <optgroup label="Common">
              {currencyOptions.common.map((c) => <option key={c}>{c}</option>)}
            </optgroup>
            {currencyOptions.others.length > 0 && (
              <optgroup label="All currencies">
                {currencyOptions.others.map((c) => <option key={c}>{c}</option>)}
              </optgroup>
            )}
          </select>
        </label>
      </header>

      <div className={cn("px-5 py-5 transition-opacity", loading && data && "opacity-50")} aria-busy={loading}>
        {error && <Notice tone="error">{error}</Notice>}
        {loading && !data && (
          <div className="space-y-3 animate-pulse">
            {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-5 bg-[var(--panel-gray)]" />)}
          </div>
        )}
        {data && (
          <>
            <dl className="space-y-2 text-sm">
              {BUDGET_CATEGORIES.map((c) => (
                <div key={c} className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">{BUDGET_CATEGORY_LABELS[c]}</dt>
                  <dd className="tabular-nums">{formatMoney(data.byCategory[c] ?? 0, data.currency)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Between cities</dt>
                <dd className="tabular-nums">{formatMoney(data.intercityTransport, data.currency)}</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-baseline justify-between border-t border-[var(--ink)] pt-4">
              <span className="text-sm font-semibold">Total</span>
              <span className="text-[29.5px] font-bold leading-none tracking-[-0.01em] tabular-nums">{formatMoney(data.grandTotal, data.currency)}</span>
            </div>
            {cities.length > 0 && (
              <div className="mt-5 border-t border-[var(--rule)] pt-4">
                <p className="mb-2 text-xs font-semibold text-[var(--muted)]">By city (daily costs)</p>
                <dl className="space-y-1.5 text-sm">
                  {cities.map(([city, total]) => (
                    <div key={city} className="flex justify-between gap-4">
                      <dt>{city}</dt>
                      <dd className="tabular-nums">{formatMoney(total, data.currency)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** ITN-16: intercity transport costs, kept separate from daily budgets. */
export function TransportPanel({
  itineraryId,
  costs,
  cities,
  busy,
  run,
}: {
  itineraryId: string;
  costs: TransportCost[];
  cities: string[];
  busy: boolean;
  run: RunAction;
}) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <section className="border border-[var(--rule)] bg-white">
      <header className="flex items-center justify-between border-b border-[var(--rule)] px-5 py-4">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">Between cities</h2>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-[13px] font-semibold hover:underline underline-offset-4 cursor-pointer">
            <PlusIcon className="h-3.5 w-3.5" /> Add
          </button>
        )}
      </header>
      <div className="px-5 py-4">
        {costs.length === 0 && !open && <p className="text-sm text-[var(--muted)]">Add flights, trains or transfers between your cities.</p>}
        <ul className="divide-y divide-[var(--rule)]">
          {costs.map((t) =>
            editingId === t._id ? (
              <li key={t._id} className="py-2">
                <TransportForm
                  busy={busy}
                  cities={cities}
                  initial={t}
                  onCancel={() => setEditingId(null)}
                  onSubmit={async (values) => {
                    const ok = await run(() => itinerariesApi.updateTransport(t._id, values), "Transport cost updated");
                    if (ok) setEditingId(null);
                  }}
                />
              </li>
            ) : (
            <li key={t._id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium break-words">{t.fromCity} → {t.toCity}</p>
                <p className="text-xs capitalize text-[var(--muted)]">{t.mode}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular-nums">{formatMoney(t.amount, t.currency)}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditingId(t._id)}
                  className="text-xs font-semibold hover:underline underline-offset-4 disabled:opacity-40 cursor-pointer"
                  aria-label="Edit transport cost"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Remove this transport cost?")) run(() => itinerariesApi.removeTransport(t._id), "Transport cost removed");
                  }}
                  className="text-[var(--muted)] hover:text-[var(--status-alert)] disabled:opacity-40 cursor-pointer"
                  aria-label="Remove transport cost"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
            )
          )}
        </ul>

        {open && (
          <div className="mt-3">
            <TransportForm
              busy={busy}
              cities={cities}
              onCancel={() => setOpen(false)}
              onSubmit={async (values) => {
                const ok = await run(() => itinerariesApi.addTransport(itineraryId, values), "Transport cost added");
                if (ok) setOpen(false);
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

const TRANSPORT_MODES = ["flight", "train", "bus", "car", "ferry", "other"];

function TransportForm({
  busy,
  cities,
  initial,
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  cities: string[];
  initial?: Omit<TransportCost, "_id">;
  onSubmit: (values: Omit<TransportCost, "_id">) => void;
  onCancel: () => void;
}) {
  const [fromCity, setFromCity] = useState(initial?.fromCity ?? cities[0] ?? "");
  const [toCity, setToCity] = useState(initial?.toCity ?? cities[1] ?? "");
  const [mode, setMode] = useState(initial?.mode ?? "flight");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? "USD");
  const modes = TRANSPORT_MODES.includes(mode) ? TRANSPORT_MODES : [...TRANSPORT_MODES, mode];

  return (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit({ fromCity: fromCity.trim(), toCity: toCity.trim(), mode: mode.trim(), amount: Number(amount), currency });
            }}
          >
            <datalist id="voya-itinerary-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
            <div className="grid grid-cols-2 gap-2">
              <label className={labelClass}>
                From
                <input list="voya-itinerary-cities" className={cn(inputClass, "mt-1.5 h-10")} value={fromCity} onChange={(e) => setFromCity(e.target.value)} required />
              </label>
              <label className={labelClass}>
                To
                <input list="voya-itinerary-cities" className={cn(inputClass, "mt-1.5 h-10")} value={toCity} onChange={(e) => setToCity(e.target.value)} required />
              </label>
            </div>
            <label className={labelClass}>
              Mode
              <select className={cn(inputClass, "mt-1.5 h-10")} value={mode} onChange={(e) => setMode(e.target.value)}>
                {modes.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-[1fr_88px] gap-2">
              <label className={labelClass}>
                Amount
                <input type="number" min="0" step="0.01" inputMode="decimal" className={cn(inputClass, "mt-1.5 h-10 tabular-nums")} value={amount} onChange={(e) => setAmount(e.target.value)} required />
              </label>
              <CurrencyInput value={currency} onChange={setCurrency} />
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={cn(btnPrimary, "h-10 px-5")}>{initial ? "Save" : "Add cost"}</button>
              <button type="button" onClick={onCancel} className={cn(btnOutline, "h-10")}>Cancel</button>
            </div>
          </form>
  );
}
