"use client";

import { useEffect, useState } from "react";
import { COMMON_CURRENCIES, fetchItineraryCurrencies } from "./currencies-client";

export { COMMON_CURRENCIES };

/** Currency codes the backend accepts (from Countries.csv or FXRatesAPI), loaded once per page. */
export function useCurrencies(): string[] {
  const [codes, setCodes] = useState<string[]>([...COMMON_CURRENCIES]);
  useEffect(() => {
    let active = true;
    fetchItineraryCurrencies()
      .then((list) => {
        if (active) setCodes(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return codes;
}

/** Common codes first, then the rest alphabetically; always includes `current`. */
export function orderCurrencies(
  codes: string[],
  current?: string
): { common: string[]; others: string[] } {
  const all = new Set(codes);
  if (current) all.add(current);
  const common = COMMON_CURRENCIES.filter((c) => all.has(c));
  const others = [...all].filter((c) => !COMMON_CURRENCIES.includes(c)).sort();
  return { common, others };
}
