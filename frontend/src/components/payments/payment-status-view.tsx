"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon, DangerCircleIcon, ClockIcon } from "@/components/ui/icons";
import { btnOutline, btnPrimary, Notice } from "@/components/ui/voya-ui";
import { paymentsApi } from "@/lib/payments-api";
import { cn } from "@/lib/utils";
import type { PaymentInit, PaymentRecord } from "@/types/payments";
import { formatDateTime, formatPaymentAmount, PaymentStatusTag } from "./payment-ui";
import { StripePaymentForm } from "./stripe-payment-form";

const POLL_MS = 2500;
const POLL_LIMIT = 24;   // ~1 minute, then ask the user to refresh

/**
 * PAY-01: shows the verified payment outcome. While Stripe is still settling, the page polls
 * GET /payments/:id, which re-checks Stripe server-side; the booking is only confirmed after that check.
 */
export function PaymentStatusView({ initial }: { initial: PaymentRecord }) {
  const router = useRouter();
  const [payment, setPayment] = useState(initial);
  const [polls, setPolls] = useState(0);
  const [retrySession, setRetrySession] = useState<PaymentInit | null>(null);
  const [retryError, setRetryError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const refreshed = useRef(false);

  const settling = payment.status === "pending" || payment.status === "processing";

  useEffect(() => {
    if (!settling || polls >= POLL_LIMIT || retrySession) return;
    const t = setTimeout(async () => {
      try {
        setPayment(await paymentsApi.get(payment._id));
      } catch {
        /* keep the last known state; next tick tries again */
      }
      setPolls((n) => n + 1);
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [settling, polls, payment._id, retrySession]);

  // Refresh server components (payment history) once the outcome is final.
  useEffect(() => {
    if (!settling && !refreshed.current && payment.status !== initial.status) {
      refreshed.current = true;
      router.refresh();
    }
  }, [settling, payment.status, initial.status, router]);

  async function retry() {
    setRetrying(true);
    setRetryError("");
    try {
      setRetrySession(await paymentsApi.retry(payment._id));
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : "The payment couldn’t be restarted.");
    } finally {
      setRetrying(false);
    }
  }

  const amount = formatPaymentAmount(payment.amount, payment.currency);
  const bookingHref = `/payments/${payment.bookingType}/${payment.bookingId}`;

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-5">
        <StatusSymbol status={payment.status} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[clamp(34px,3.6vw,52px)] font-bold leading-none tracking-[-0.01em]">{headline(payment.status)}</h1>
            <PaymentStatusTag status={payment.status} />
          </div>
          <p className="mt-3 max-w-xl text-[15px] leading-snug text-[var(--muted)]">{explanation(payment, amount)}</p>
        </div>
      </div>

      <dl className="max-w-xl divide-y divide-[var(--rule)] border-y border-[var(--rule)] text-sm">
        <Row label="Amount" value={amount} />
        <Row label="Booking" value={payment.bookingType === "flight" ? "Flight booking" : "Hotel reservation"} />
        {payment.paidAt && <Row label="Paid on" value={formatDateTime(payment.paidAt)} />}
        {payment.attempts && payment.attempts > 1 && <Row label="Attempts" value={String(payment.attempts)} />}
        <Row label="Payment reference" value={payment._id} />
      </dl>

      {settling && polls >= POLL_LIMIT && (
        <Notice tone="hold">This is taking longer than usual. Your bank may still be confirming the payment; refresh this page in a minute.</Notice>
      )}

      {payment.status === "failed" && (
        <div className="max-w-xl space-y-4">
          {retryError && <Notice tone="error">{retryError}</Notice>}
          {retrySession?.clientSecret ? (
            <div className="border border-[var(--ink)] p-5">
              <StripePaymentForm
                clientSecret={retrySession.clientSecret}
                paymentId={retrySession.payment._id}
                amount={retrySession.payment.amount}
                currency={retrySession.payment.currency}
                onConfirmed={() => {
                  setRetrySession(null);
                  setPayment((p) => ({ ...p, status: "pending", failureReason: undefined }));
                  setPolls(0);
                }}
              />
            </div>
          ) : (
            <button type="button" onClick={retry} disabled={retrying} className={btnPrimary}>
              {retrying ? "Preparing…" : "Try payment again"}
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Link href={bookingHref} className={btnOutline}>Booking payment details</Link>
        {payment.status === "succeeded" && payment.bookingType === "flight" && (
          <Link href="/flights" className={btnOutline}>Search more flights</Link>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 py-2.5">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="min-w-0 break-all text-right tabular-nums">{value}</dd>
    </div>
  );
}

function StatusSymbol({ status }: { status: PaymentRecord["status"] }) {
  const ok = status === "succeeded";
  const bad = status === "failed";
  return (
    <span
      className={cn(
        "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border",
        ok && "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]",
        bad && "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]",
        !ok && !bad && "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--status-hold)]"
      )}
      aria-hidden="true"
    >
      {ok ? <CheckIcon className="h-6 w-6" /> : bad ? <DangerCircleIcon className="h-6 w-6" /> : <ClockIcon className="h-6 w-6 animate-pulse" />}
    </span>
  );
}

function headline(status: PaymentRecord["status"]) {
  return {
    succeeded: "Payment confirmed",
    failed: "Payment didn’t go through",
    refunded: "Payment refunded",
    processing: "Confirming your payment",
    pending: "Confirming your payment",
  }[status];
}

function explanation(payment: PaymentRecord, amount: string) {
  const p = { ...payment, failureReason: payment.failureReason?.replace(/\.+\s*$/, "") };
  switch (p.status) {
    case "succeeded":
      return `We received ${amount} and your booking is confirmed.`;
    case "failed":
      return p.failureReason ? `${p.failureReason}. Your booking hasn’t been confirmed.` : "Your booking hasn’t been confirmed. You can try again while it’s still available.";
    case "refunded":
      return p.failureReason
        ? `${p.failureReason}. The full amount is being returned to your card.`
        : "This payment has been returned to your card.";
    default:
      return "We’re checking the result with our payment provider. This page updates automatically.";
  }
}
