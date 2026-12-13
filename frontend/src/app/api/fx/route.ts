import { NextResponse } from "next/server";

const FALLBACK_RATES = {
  EGP: 1,
  USD: 0.0184,
  EUR: 0.0171,
} as const;

type FxSource = "fxratesapi" | "open-er-api" | "fallback";

interface FxPayload {
  base: "EGP";
  rates: {
    EGP: number;
    USD: number;
    EUR: number;
  };
  source: FxSource;
  updatedAt: string;
}

function normalizeRates(raw?: Record<string, unknown>): {
  USD: number;
  EUR: number;
} | null {
  if (!raw) return null;
  const usd = Number(raw.USD);
  const eur = Number(raw.EUR);
  if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(eur) || eur <= 0) {
    return null;
  }
  return {
    USD: Number(usd.toFixed(6)),
    EUR: Number(eur.toFixed(6)),
  };
}

async function fetchFromFxRatesApi(): Promise<FxPayload | null> {
  const apiKey = process.env.FXRATES_API_KEY?.trim();
  const url = `https://api.fxratesapi.com/latest?base=EGP&currencies=EGP,USD,EUR${
    apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : ""
  }`;
  try {
    const res = await fetch(url, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      success?: boolean;
      rates?: Record<string, unknown>;
      date?: string;
    };
    if (!data?.success) return null;
    const parsed = normalizeRates(data.rates);
    if (!parsed) return null;
    return {
      base: "EGP",
      rates: { EGP: 1, ...parsed },
      source: "fxratesapi",
      updatedAt: data.date || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchFromOpenErApi(): Promise<FxPayload | null> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/EGP", {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, unknown>;
      time_last_update_utc?: string;
    };
    if (data?.result !== "success") return null;
    const parsed = normalizeRates(data.rates);
    if (!parsed) return null;
    return {
      base: "EGP",
      rates: { EGP: 1, ...parsed },
      source: "open-er-api",
      updatedAt: data.time_last_update_utc || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const primary = await fetchFromFxRatesApi();
  if (primary) {
    return NextResponse.json(primary);
  }

  const secondary = await fetchFromOpenErApi();
  if (secondary) {
    return NextResponse.json(secondary);
  }

  return NextResponse.json({
    base: "EGP",
    rates: { ...FALLBACK_RATES },
    source: "fallback",
    updatedAt: new Date().toISOString(),
  } satisfies FxPayload);
}
