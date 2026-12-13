export const SUPPORTED_CURRENCIES = ["EGP", "USD", "EUR"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export interface FxRatesMap {
  EGP: number;
  USD: number;
  EUR: number;
}

export const DEFAULT_RATES: FxRatesMap = {
  EGP: 1,
  USD: 0.0184,
  EUR: 0.0171,
};
