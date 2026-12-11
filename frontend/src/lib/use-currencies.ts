"use client";

import { useEffect, useState } from "react";
import { DISPLAY_CURRENCIES } from "./itinerary-format";

/** Most-used codes shown first in currency dropdowns. */
export const COMMON_CURRENCIES: readonly string[] = DISPLAY_CURRENCIES;

let cached: Promise<string[]> | null = null;

function loadCurrencies(): Promise<string[]> {
  cached ??= fetch("/api/itineraries/currencies", { headers: { Accept: "application/json" } })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((data: { codes?: string[] }) => (Array.isArray(data.codes) && data.codes.length ? data.codes : [...COMMON_CURRENCIES]))
    .catch(() => {
      cached = null;   // try again next time instead of caching the failure
      return [...COMMON_CURRENCIES];
    });
  return cached;
}

/** Currency codes the backend accepts (from Countries.csv or FXRatesAPI), loaded once per page. */
export function useCurrencies(): string[] {
  const [codes, setCodes] = useState<string[]>([...COMMON_CURRENCIES]);
  useEffect(() => {
    let active = true;
    loadCurrencies().then((list) => active && setCodes(list));
    return () => {
      active = false;
    };
  }, []);
  return codes;
}

/** Common codes first, then the rest alphabetically; always includes `current`. */
export function orderCurrencies(codes: string[], current?: string): { common: string[]; others: string[] } {
  const all = new Set(codes);
  if (current) all.add(current);
  const common = COMMON_CURRENCIES.filter((c) => all.has(c));
  const others = [...all].filter((c) => !COMMON_CURRENCIES.includes(c)).sort();
  return { common, others };
}
