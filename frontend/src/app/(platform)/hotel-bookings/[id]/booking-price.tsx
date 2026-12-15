"use client";

import { useCurrency } from "@/components/providers/currency-provider";

export function BookingPrice({
  amount,
  baseCurrency = "EGP",
}: {
  amount: number;
  baseCurrency?: string;
}) {
  const { formatPrice } = useCurrency();
  return <>{formatPrice(amount, baseCurrency)}</>;
}
