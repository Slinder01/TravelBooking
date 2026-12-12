"use client";

import { FormEvent, useMemo, useState } from "react";
import { loadStripe, type StripeElementsOptions } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { m } from "motion/react";
import { ArrowRightIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { formatCurrency } from "@/lib/utils";

const rawPublishableKey =
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "";

export function hasConfiguredStripeKey(): boolean {
  return (
    rawPublishableKey.startsWith("pk_") &&
    !rawPublishableKey.includes("replace_me")
  );
}

let cachedStripePromise: ReturnType<typeof loadStripe> | null = null;

function getStripePromise() {
  if (!hasConfiguredStripeKey()) return null;
  if (!cachedStripePromise) {
    cachedStripePromise = loadStripe(rawPublishableKey);
  }
  return cachedStripePromise;
}

interface StripePaymentFormProps {
  clientSecret: string;
  paymentId: string;
  amount: number;
  currency: string;
  disabled?: boolean;
  onPaymentSucceeded: (paymentId: string) => Promise<void>;
  onRetryPayment: () => Promise<void>;
}

interface InnerPaymentFormProps {
  paymentId: string;
  amount: number;
  currency: string;
  disabled?: boolean;
  onPaymentSucceeded: (paymentId: string) => Promise<void>;
  onRetryPayment: () => Promise<void>;
}

function InnerPaymentForm({
  paymentId,
  amount,
  currency,
  disabled,
  onPaymentSucceeded,
  onRetryPayment,
}: InnerPaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stripe || !elements || disabled || isProcessing) return;

    try {
      setIsProcessing(true);
      setErrorMessage(null);

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
        confirmParams: {
          return_url: window.location.href,
        },
      });

      if (error) {
        setErrorMessage(
          error.message || "Payment authorization failed. Check your card details."
        );
        return;
      }

      if (
        paymentIntent?.status === "succeeded" ||
        paymentIntent?.status === "processing"
      ) {
        await onPaymentSucceeded(paymentId);
      } else {
        setErrorMessage(
          "Payment requires additional verification or did not complete."
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to complete payment."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRetryClick = async () => {
    try {
      setIsRetrying(true);
      setErrorMessage(null);
      await onRetryPayment();
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="border border-[var(--rule)] rounded-none p-4 sm:p-5 bg-white">
        <PaymentElement options={{ layout: "tabs" }} />
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="border border-[var(--status-cancelled)]/35 bg-[var(--status-cancelled-bg)]/50 px-4 py-3 text-xs text-[var(--status-cancelled)] flex flex-wrap items-center justify-between gap-3"
        >
          <span className="font-medium leading-relaxed">{errorMessage}</span>
          <button
            type="button"
            disabled={isRetrying || disabled}
            onClick={handleRetryClick}
            className="text-xs font-bold underline underline-offset-4 hover:opacity-80 cursor-pointer disabled:opacity-50"
          >
            {isRetrying ? "Refreshing session..." : "Retry payment"}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="inline-flex items-center gap-2 text-xs text-[var(--muted)]">
          <ShieldCheckIcon className="w-4 h-4 text-[var(--status-confirmed)]" />
          <span>Encrypted card processing</span>
        </div>

        <m.button
          type="submit"
          disabled={!stripe || !elements || isProcessing || disabled}
          whileTap={
            !stripe || !elements || isProcessing || disabled
              ? undefined
              : { scale: 0.98 }
          }
          className="h-12 px-7 bg-[var(--ink)] text-white text-sm font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors inline-flex items-center gap-2 group cursor-pointer disabled:opacity-50"
        >
          <span>
            {isProcessing
              ? "Authorizing payment..."
              : `Pay ${formatCurrency(amount, currency)}`}
          </span>
          {!isProcessing && (
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          )}
        </m.button>
      </div>
    </form>
  );
}

export function StripePaymentForm({
  clientSecret,
  paymentId,
  amount,
  currency,
  disabled,
  onPaymentSucceeded,
  onRetryPayment,
}: StripePaymentFormProps) {
  const stripePromise = useMemo(() => getStripePromise(), []);

  const options = useMemo<StripeElementsOptions>(
    () => ({
      clientSecret,
      appearance: {
        theme: "flat",
        variables: {
          colorPrimary: "#081b0d",
          colorBackground: "#ffffff",
          colorText: "#081b0d",
          colorDanger: "#a63218",
          borderRadius: "0px",
          fontFamily: "Plus Jakarta Sans, system-ui, sans-serif",
        },
      },
    }),
    [clientSecret]
  );

  if (!stripePromise) {
    return null;
  }

  return (
    <Elements stripe={stripePromise} options={options} key={clientSecret}>
      <InnerPaymentForm
        paymentId={paymentId}
        amount={amount}
        currency={currency}
        disabled={disabled}
        onPaymentSucceeded={onPaymentSucceeded}
        onRetryPayment={onRetryPayment}
      />
    </Elements>
  );
}
