"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useAuth } from "@/components/providers/auth-provider";
import {
  DEFAULT_RATES,
  type FxRatesMap,
  type SupportedCurrency,
} from "@/lib/currency-config";
import { fetchFxRates } from "@/lib/fx-client";
import { formatCurrency } from "@/lib/utils";

const CURRENCY_COOKIE = "voya_currency";
const listeners = new Set<() => void>();

function normalizeCurrency(raw?: string | null): SupportedCurrency | null {
  const val = raw?.trim().toUpperCase();
  if (val === "USD" || val === "EUR" || val === "EGP") {
    return val;
  }
  return null;
}

function readRawCurrencyCookie(): SupportedCurrency | null {
  if (typeof document === "undefined") return null;
  const prefix = `${CURRENCY_COOKIE}=`;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(prefix));
  return normalizeCurrency(match?.slice(prefix.length));
}

function readCurrencyCookie(): SupportedCurrency {
  return readRawCurrencyCookie() ?? "EGP";
}

function subscribeCurrencyCookie(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function writeCurrencyCookie(next: SupportedCurrency): void {
  if (typeof document !== "undefined") {
    document.cookie = `${CURRENCY_COOKIE}=${next}; path=/; max-age=2592000; SameSite=Lax`;
  }
  for (const listener of listeners) {
    listener();
  }
}

interface CurrencyContextValue {
  currency: SupportedCurrency;
  setCurrency: (next: SupportedCurrency) => void;
  rates: FxRatesMap;
  rateSource: string;
  convertFromEgp: (amountInEgp: number) => number;
  formatPrice: (amountInEgp: number, baseCurrency?: string) => string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const currency = useSyncExternalStore<SupportedCurrency>(
    subscribeCurrencyCookie,
    readCurrencyCookie,
    () => "EGP"
  );
  const [rates, setRates] = useState<FxRatesMap>(DEFAULT_RATES);
  const [rateSource, setRateSource] = useState<string>("fallback");
  const userOverrodeRef = useRef(false);
  const wasAuthenticatedRef = useRef(false);
  const lastSyncedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      if (wasAuthenticatedRef.current) {
        wasAuthenticatedRef.current = false;
        userOverrodeRef.current = false;
      }
      lastSyncedRef.current = null;
      return;
    }

    wasAuthenticatedRef.current = true;
    const preferred = normalizeCurrency(user.preferredCurrency);
    if (!preferred) return;

    const syncKey = `${user.id}:${preferred}`;
    if (lastSyncedRef.current === syncKey) return;

    const cookieVal = readRawCurrencyCookie();
    if (!cookieVal || !userOverrodeRef.current) {
      lastSyncedRef.current = syncKey;
      if (cookieVal !== preferred) {
        writeCurrencyCookie(preferred);
      }
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    fetchFxRates()
      .then((payload) => {
        if (!active || !payload?.rates) return;
        const usd = Number(payload.rates.USD);
        const eur = Number(payload.rates.EUR);
        if (usd > 0 && eur > 0) {
          setRates({ EGP: 1, USD: usd, EUR: eur });
          if (payload.source) setRateSource(payload.source);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const setCurrency = useCallback((next: SupportedCurrency) => {
    userOverrodeRef.current = true;
    writeCurrencyCookie(next);
  }, []);

  const convertFromEgp = useCallback(
    (amountInEgp: number) => {
      const rate = rates[currency] ?? 1;
      const converted = amountInEgp * rate;
      return currency === "EGP"
        ? Math.round(converted)
        : Math.round(converted * 100) / 100;
    },
    [currency, rates]
  );

  const formatPrice = useCallback(
    (amountInEgp: number, baseCurrency = "EGP") => {
      const normalizedBase = baseCurrency.toUpperCase();
      if (normalizedBase !== "EGP") {
        return formatCurrency(amountInEgp, normalizedBase);
      }
      return formatCurrency(convertFromEgp(amountInEgp), currency);
    },
    [convertFromEgp, currency]
  );

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      setCurrency,
      rates,
      rateSource,
      convertFromEgp,
      formatPrice,
    }),
    [currency, setCurrency, rates, rateSource, convertFromEgp, formatPrice]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    return {
      currency: "EGP",
      setCurrency: writeCurrencyCookie,
      rates: DEFAULT_RATES,
      rateSource: "fallback",
      convertFromEgp: (amountInEgp) => amountInEgp,
      formatPrice: (amountInEgp, baseCurrency = "EGP") =>
        formatCurrency(amountInEgp, baseCurrency),
    };
  }
  return ctx;
}
