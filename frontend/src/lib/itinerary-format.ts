/** Itinerary dates are stored as UTC calendar dates; always format in UTC so they never shift a day. */
export function formatItineraryDate(value: string | Date, options: Intl.DateTimeFormatOptions = {}) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    ...options,
  }).format(date);
}

export function toDateInputValue(value: string | Date) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

export function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** Groups consecutive days spent in the same city, e.g. "Cairo · Days 1–3". */
export function cityGroups(days: Array<{ city: string; dayNumber: number }>) {
  const groups: Array<{ city: string; from: number; to: number }> = [];
  for (const day of days) {
    const last = groups[groups.length - 1];
    if (last && last.city.trim().toLowerCase() === day.city.trim().toLowerCase()) last.to = day.dayNumber;
    else groups.push({ city: day.city, from: day.dayNumber, to: day.dayNumber });
  }
  return groups;
}

export function tripLength(days?: unknown[]) {
  const n = days?.length ?? 0;
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/** Common display currencies; any supported ISO code can still be typed. */
export const DISPLAY_CURRENCIES = ["USD", "EUR", "GBP", "EGP", "AED", "SAR", "JPY"] as const;
