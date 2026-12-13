const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const PAYMENT_FORMATTERS: Record<string, Intl.NumberFormat> = {
  EGP: new Intl.NumberFormat("en-US", { style: "currency", currency: "EGP" }),
  USD: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }),
  EUR: new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" }),
  GBP: new Intl.NumberFormat("en-US", { style: "currency", currency: "GBP" }),
  AED: new Intl.NumberFormat("en-US", { style: "currency", currency: "AED" }),
  SAR: new Intl.NumberFormat("en-US", { style: "currency", currency: "SAR" }),
};

export function formatPaymentAmount(amount: number, currency: string) {
  const upper = currency.toUpperCase();
  const cached = PAYMENT_FORMATTERS[upper];
  if (cached) return cached.format(amount);
  try {
    return amount.toLocaleString("en-US", { style: "currency", currency: upper });
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatDateTime(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : DATE_TIME_FORMATTER.format(d);
}
