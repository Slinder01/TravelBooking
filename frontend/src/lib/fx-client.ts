import type { FxRatesMap } from "./currency-config";

export async function fetchFxRates(): Promise<{
  rates?: Partial<FxRatesMap>;
  source?: string;
} | null> {
  try {
    const res = await fetch("/api/fx");
    if (!res.ok) return null;
    return (await res.json()) as {
      rates?: Partial<FxRatesMap>;
      source?: string;
    };
  } catch {
    return null;
  }
}
