import { loadStripe, type Stripe } from "@stripe/stripe-js";

/** Stripe test-mode publishable key. Only the publishable key ever reaches the browser. */
export const STRIPE_PUBLISHABLE_KEY = (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "").trim();

export const isStripeConfigured =
  STRIPE_PUBLISHABLE_KEY.startsWith("pk_") && !STRIPE_PUBLISHABLE_KEY.includes("replace_me");

export function hasConfiguredStripeKey(): boolean {
  return isStripeConfigured;
}

let stripePromise: Promise<Stripe | null> | null = null;

/** Loads Stripe.js once per page session. */
export function getStripe() {
  if (!isStripeConfigured) return Promise.resolve(null);
  stripePromise ??= loadStripe(STRIPE_PUBLISHABLE_KEY);
  return stripePromise;
}
