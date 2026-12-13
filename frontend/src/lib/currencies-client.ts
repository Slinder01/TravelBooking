import { DISPLAY_CURRENCIES } from "./itinerary-format";

/** Most-used codes shown first in currency dropdowns. */
export const COMMON_CURRENCIES: readonly string[] = DISPLAY_CURRENCIES;

let cached: Promise<string[]> | null = null;

export function fetchItineraryCurrencies(): Promise<string[]> {
  cached ??= fetch("/api/itineraries/currencies", {
    headers: { Accept: "application/json" },
  })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((data: { codes?: string[] }) =>
      Array.isArray(data.codes) && data.codes.length ? data.codes : [...COMMON_CURRENCIES]
    )
    .catch(() => {
      cached = null;
      return [...COMMON_CURRENCIES];
    });
  return cached;
}
