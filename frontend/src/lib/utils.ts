import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m > 0 ? `${m}m` : ""}`.trim();
}

const INT_FORMATTERS: Record<string, Intl.NumberFormat> = {
  EGP: new Intl.NumberFormat("en-US", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }),
  USD: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }),
  EUR: new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
  GBP: new Intl.NumberFormat("en-US", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }),
  AED: new Intl.NumberFormat("en-US", { style: "currency", currency: "AED", maximumFractionDigits: 0 }),
  SAR: new Intl.NumberFormat("en-US", { style: "currency", currency: "SAR", maximumFractionDigits: 0 }),
  CAD: new Intl.NumberFormat("en-US", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }),
  AUD: new Intl.NumberFormat("en-US", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }),
  CHF: new Intl.NumberFormat("en-US", { style: "currency", currency: "CHF", maximumFractionDigits: 0 }),
  JPY: new Intl.NumberFormat("en-US", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }),
};

const DEC_FORMATTERS: Record<string, Intl.NumberFormat> = {
  EGP: new Intl.NumberFormat("en-US", { style: "currency", currency: "EGP", maximumFractionDigits: 2 }),
  USD: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }),
  EUR: new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }),
  GBP: new Intl.NumberFormat("en-US", { style: "currency", currency: "GBP", maximumFractionDigits: 2 }),
  AED: new Intl.NumberFormat("en-US", { style: "currency", currency: "AED", maximumFractionDigits: 2 }),
  SAR: new Intl.NumberFormat("en-US", { style: "currency", currency: "SAR", maximumFractionDigits: 2 }),
  CAD: new Intl.NumberFormat("en-US", { style: "currency", currency: "CAD", maximumFractionDigits: 2 }),
  AUD: new Intl.NumberFormat("en-US", { style: "currency", currency: "AUD", maximumFractionDigits: 2 }),
  CHF: new Intl.NumberFormat("en-US", { style: "currency", currency: "CHF", maximumFractionDigits: 2 }),
  JPY: new Intl.NumberFormat("en-US", { style: "currency", currency: "JPY", maximumFractionDigits: 2 }),
};

export function formatCurrency(amount: number, currency = "EGP"): string {
  const upper = currency.toUpperCase();
  const useInt = upper === "EGP" || Number.isInteger(amount);
  const formatter = useInt ? INT_FORMATTERS[upper] : DEC_FORMATTERS[upper];
  if (formatter) {
    return formatter.format(amount);
  }
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: upper,
    maximumFractionDigits: useInt ? 0 : 2,
  });
}
