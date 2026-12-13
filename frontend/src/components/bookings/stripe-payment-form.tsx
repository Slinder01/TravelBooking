"use client";

import { FormEvent, useMemo, useState } from "react";
import type { StripeElementsOptions } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { m } from "motion/react";
import { ArrowRightIcon, RestartIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { getStripe, hasConfiguredStripeKey } from "@/lib/stripe-client";
import { formatCurrency } from "@/lib/utils";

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

function getPaymentResultError(
  error: { message?: string } | undefined,
  status: string | undefined
): string | null {
  if (error) {
    return error.message || "Payment authorization failed. Check your card details.";
  }
  if (status !== "succeeded" && status !== "processing") {
    return "Payment requires additional verification or did not complete.";
  }
  return null;
}

function PaymentErrorAlert({
  errorMessage,
  isRetrying,
  disabled,
  onRetry,
}: {
  errorMessage: string | null;
  isRetrying: boolean;
  disabled?: boolean;
  onRetry: () => void;
}) {
  if (!errorMessage) return null;

  return (
    <div
      role="alert"
      className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-xs text-[var(--status-alert)] flex flex-wrap items-center justify-between gap-3"
    >
      <span className="font-medium leading-relaxed">{errorMessage}</span>
      <button
        type="button"
        disabled={isRetrying || disabled}
        onClick={onRetry}
        className="text-xs font-bold underline underline-offset-4 hover:opacity-80 cursor-pointer disabled:opacity-50"
      >
        {isRetrying ? "Refreshing session..." : "Retry payment"}
      </button>
    </div>
  );
}

function PaymentSubmitFooter({
  amount,
  currency,
  isProcessing,
  isSubmitDisabled,
}: {
  amount: number;
  currency: string;
  isProcessing: boolean;
  isSubmitDisabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
      <div className="inline-flex items-center gap-2 text-xs text-[var(--muted)]">
        <ShieldCheckIcon className="w-4 h-4 text-[var(--status-confirmed)]" />
        <span>Encrypted card processing</span>
      </div>

      <m.button
        type="submit"
        disabled={isSubmitDisabled}
        whileTap={isSubmitDisabled ? undefined : { scale: 0.98 }}
        className="h-12 px-7 bg-[var(--ink)] text-white text-sm font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors inline-flex items-center gap-2 group cursor-pointer disabled:opacity-50"
      >
        {isProcessing && <RestartIcon className="w-4 h-4 animate-spin" />}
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
  );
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
  const [isElementReady, setIsElementReady] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitDisabled =
    !stripe || !elements || !isElementReady || isProcessing || Boolean(disabled);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stripe || !elements || disabled || isProcessing) return;

    try {
      setIsProcessing(true);
      setErrorMessage(null);

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
        confirmParams: { return_url: window.location.href },
      });

      const failureMessage = getPaymentResultError(error, paymentIntent?.status);
      if (failureMessage) {
        setErrorMessage(failureMessage);
        return;
      }

      await onPaymentSucceeded(paymentId);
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
      <div className="relative border border-[var(--rule)] rounded-none p-4 sm:p-5 bg-white min-h-[196px]">
        {!isElementReady && (
          <div aria-hidden="true" className="space-y-3 animate-pulse">
            <div className="h-10 w-full bg-[var(--panel-gray)]" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-10 bg-[var(--panel-gray)]" />
              <div className="h-10 bg-[var(--panel-gray)]" />
            </div>
            <div className="h-10 w-2/3 bg-[var(--panel-gray)]" />
          </div>
        )}
        <div
          className={
            isElementReady
              ? "opacity-100 transition-opacity duration-200"
              : "opacity-0 absolute inset-4 pointer-events-none"
          }
        >
          <PaymentElement
            options={{ layout: "tabs" }}
            onReady={() => setIsElementReady(true)}
          />
        </div>
      </div>

      <PaymentErrorAlert
        errorMessage={errorMessage}
        isRetrying={isRetrying}
        disabled={disabled}
        onRetry={handleRetryClick}
      />

      <PaymentSubmitFooter
        amount={amount}
        currency={currency}
        isProcessing={isProcessing}
        isSubmitDisabled={isSubmitDisabled}
      />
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
  const stripePromise = useMemo(
    () => (hasConfiguredStripeKey() ? getStripe() : null),
    []
  );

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
