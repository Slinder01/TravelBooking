"use client";

import { useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Appearance } from "@stripe/stripe-js";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { btnPrimary, Notice } from "@/components/ui/voya-ui";
import { getStripe, isStripeConfigured } from "@/lib/stripe-client";
import { formatPaymentAmount } from "@/lib/payment-format";
import { cn } from "@/lib/utils";

/** Stripe Elements styled with Voya tokens: square fields, #202121 ink, HelveticaNowDisplay. */
const appearance: Appearance = {
  theme: "flat",
  variables: {
    colorPrimary: "#202121",
    colorText: "#202121",
    colorTextSecondary: "#7A7A7A",
    colorDanger: "#8C2D2D",
    colorBackground: "#FFFFFF",
    fontFamily: '"HelveticaNowDisplay", "Helvetica Neue", Arial, sans-serif',
    fontSizeBase: "15px",
    borderRadius: "0px",
    spacingUnit: "4px",
  },
  rules: {
    ".Input": { border: "1px solid #D4D3D2", boxShadow: "none", padding: "12px 14px" },
    ".Input:focus": { border: "1px solid #202121", boxShadow: "none" },
    ".Label": { fontWeight: "600", fontSize: "13px" },
    ".Tab": { border: "1px solid #D4D3D2", boxShadow: "none" },
    ".Tab--selected": { border: "1px solid #202121" },
  },
};

interface StripePaymentFormProps {
  clientSecret: string;
  paymentId: string;
  amount: number;
  currency: string;
  /** Called after Stripe accepts the payment without a redirect. */
  onConfirmed: () => void;
}

/** PAY-01: card details go straight to Stripe; the app never sees or stores raw card data. */
export function StripePaymentForm(props: StripePaymentFormProps) {
  if (!isStripeConfigured) {
    return (
      <Notice tone="error">
        Online card checkout is temporarily unavailable. Please try again shortly or contact Voya support.
      </Notice>
    );
  }
  return (
    <Elements stripe={getStripe()} options={{ clientSecret: props.clientSecret, appearance }} key={props.clientSecret}>
      <PaymentFields {...props} />
    </Elements>
  );
}

function PaymentFields({ paymentId, amount, currency, onConfirmed }: StripePaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError("");
    try {
      const { error: stripeError, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: `${window.location.origin}/payments/status/${paymentId}` },
        redirect: "if_required",
      });

      if (stripeError) {
        // Card declined, authentication failed, etc. The same form can be used again.
        setError(stripeError.message || "Your payment couldn’t be completed. Please check your details and try again.");
        return;
      }
      if (paymentIntent && ["succeeded", "processing", "requires_capture"].includes(paymentIntent.status)) {
        onConfirmed();
        return;
      }
      setError("Your payment needs another step. Please try again.");
    } catch {
      setError("Your payment couldn’t be completed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {!ready && <div className="h-44 animate-pulse bg-[var(--panel-gray)]" aria-label="Loading payment form" />}
      <div className={cn(!ready && "hidden")}>
        <PaymentElement onReady={() => setReady(true)} options={{ layout: "tabs" }} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={!stripe || !ready || submitting} className={cn(btnPrimary, "w-full")}>
        {submitting ? "Confirming payment…" : `Pay ${formatPaymentAmount(amount, currency)}`}
      </button>
      <p className="flex items-start gap-2 text-xs leading-snug text-[var(--muted)]">
        <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Payments are encrypted and processed directly by Stripe. Voya never stores your card details.
        </span>
      </p>
    </form>
  );
}
