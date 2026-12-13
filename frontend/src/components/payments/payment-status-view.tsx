"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { m } from "motion/react";
import { CheckIcon, DangerCircleIcon, ClockIcon } from "@/components/ui/icons";
import { CollapsibleSection, CopyButton } from "@/components/ui/micro-interactions";
import { btnOutline, btnPrimary, Notice } from "@/components/ui/voya-ui";
import { paymentsApi } from "@/lib/payments-api";
import { formatDateTime, formatPaymentAmount } from "@/lib/payment-format";
import { cn } from "@/lib/utils";
import type { PaymentInit, PaymentRecord, RefundRecord } from "@/types/payments";
import { PaymentStatusTag, RefundStatusTag } from "./payment-ui";
import { StripePaymentForm } from "./stripe-payment-form";

const POLL_MS = 2500;
const POLL_LIMIT = 24;

function resolveRefundState(payment: PaymentRecord, refund?: RefundRecord) {
  if (refund?.status) return refund.status;
  if (payment.status === "refund_pending") return "pending";
  if (payment.status === "refund_failed") return "failed";
  if (payment.status === "refunded") return "unknown";
  return null;
}

function getRefundMessage(refundState: string | null, refund?: RefundRecord): string {
  if (refundState === "succeeded" && refund) {
    return `A refund of ${formatPaymentAmount(refund.amount, refund.currency)} was issued.`;
  }
  if (refundState === "failed") return "Your refund could not be processed. Please contact support.";
  if (refundState === "not_applicable") return "No refund is due under the cancellation policy.";
  if (refundState === "pending") return "Your refund is still pending.";
  return "We couldn’t verify the refund. Please check again shortly.";
}

function PaymentStatusHeader({
  payment,
  refund,
  refundState,
  amount,
}: {
  payment: PaymentRecord;
  refund?: RefundRecord;
  refundState: string | null;
  amount: string;
}) {
  return (
    <div className="flex items-start gap-5">
      <StatusSymbol status={payment.status} />
      <m.div
        key={`headline-${payment.status}`}
        initial={payment.status === "succeeded" ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.24,
          delay: payment.status === "succeeded" ? 0.09 : 0,
          ease: [0.23, 1, 0.32, 1],
        }}
        className="min-w-0"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[clamp(34px,3.6vw,52px)] font-bold leading-none tracking-[-0.01em]">
            {refundState ? "Refund status" : headline(payment.status)}
          </h1>
          {refund ? (
            <RefundStatusTag status={refund.status} />
          ) : (
            !refundState && <PaymentStatusTag status={payment.status} />
          )}
        </div>
        <p className="mt-3 max-w-xl text-[15px] leading-snug text-[var(--muted)]">
          {refundState ? getRefundMessage(refundState, refund) : explanation(payment, amount)}
        </p>
      </m.div>
    </div>
  );
}

function PaymentRetrySection({
  retryError,
  retrySession,
  retrying,
  onRetry,
  onConfirmed,
}: {
  retryError: string;
  retrySession: PaymentInit | null;
  retrying: boolean;
  onRetry: () => void;
  onConfirmed: (session: PaymentInit) => void;
}) {
  return (
    <div className="max-w-xl space-y-4">
      {retryError && <Notice tone="error">{retryError}</Notice>}
      <CollapsibleSection isOpen={Boolean(retrySession?.clientSecret)}>
        {retrySession?.clientSecret && (
          <div className="border border-[var(--ink)] rounded-none rounded-br-[25px] bg-white p-5">
            <StripePaymentForm
              clientSecret={retrySession.clientSecret}
              paymentId={retrySession.payment._id}
              amount={retrySession.payment.amount}
              currency={retrySession.payment.currency}
              onConfirmed={() => onConfirmed(retrySession)}
            />
          </div>
        )}
      </CollapsibleSection>
      {!retrySession?.clientSecret && (
        <button type="button" onClick={onRetry} disabled={retrying} className={btnPrimary}>
          {retrying ? "Preparing…" : "Try payment again"}
        </button>
      )}
    </div>
  );
}

function PaymentOutcomeActions({
  payment,
  bookingHref,
}: {
  payment: PaymentRecord;
  bookingHref: string;
}) {
  const succeeded = payment.status === "succeeded";
  const isFlight = payment.bookingType === "flight";

  return (
    <div className="flex flex-wrap gap-3">
      {succeeded && (
        <Link
          href={isFlight ? `/bookings/flights/${payment.bookingId}` : `/hotel-bookings/${payment.bookingId}`}
          className={btnPrimary}
        >
          {isFlight ? "View E-Ticket" : "View Hotel Reservation"}
        </Link>
      )}
      <Link href={bookingHref} className={btnOutline}>
        Booking payment details
      </Link>
      {succeeded && (
        <Link href={isFlight ? "/flights" : "/hotel-bookings"} className={btnOutline}>
          {isFlight ? "Search more flights" : "My Hotel Bookings"}
        </Link>
      )}
    </div>
  );
}

/**
 * PAY-01: shows the verified payment outcome. While Stripe is still settling, the page polls
 * GET /payments/:id, which re-checks Stripe server-side; the booking is only confirmed after that check.
 */
export function PaymentStatusView({
  initial,
  refund,
}: {
  initial: PaymentRecord;
  refund?: RefundRecord;
}) {
  const router = useRouter();
  const [payment, setPayment] = useState(initial);
  const [polls, setPolls] = useState(0);
  const [retrySession, setRetrySession] = useState<PaymentInit | null>(null);
  const [retryError, setRetryError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const refreshed = useRef(false);

  const refundState = resolveRefundState(payment, refund);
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

  return (
    <div className="space-y-8">
      <PaymentStatusHeader
        payment={payment}
        refund={refund}
        refundState={refundState}
        amount={amount}
      />

      <dl className="max-w-xl divide-y divide-[var(--rule)] border-y border-[var(--rule)] text-sm">
        <Row label="Amount" value={amount} />
        <Row
          label="Booking"
          value={payment.bookingType === "flight" ? "Flight booking" : "Hotel reservation"}
        />
        {payment.paidAt && <Row label="Paid on" value={formatDateTime(payment.paidAt)} />}
        {payment.attempts && payment.attempts > 1 && (
          <Row label="Attempts" value={String(payment.attempts)} />
        )}
        <div className="flex items-center justify-between gap-6 py-2.5">
          <dt className="text-[var(--muted)]">Payment reference</dt>
          <dd className="min-w-0 flex items-center justify-end gap-2 break-all text-right tabular-nums">
            <span>{payment._id}</span>
            <CopyButton
              value={payment._id}
              ariaLabel="Copy payment reference"
              toastMessage="Payment reference copied."
              className="p-1.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--muted)] hover:text-[var(--ink)] shrink-0"
            />
          </dd>
        </div>
      </dl>

      {settling && polls >= POLL_LIMIT && (
        <Notice tone="hold">
          This is taking longer than usual. Your bank may still be confirming the payment; refresh this page in a minute.
        </Notice>
      )}

      {!refundState && payment.status === "failed" && (
        <PaymentRetrySection
          retryError={retryError}
          retrySession={retrySession}
          retrying={retrying}
          onRetry={retry}
          onConfirmed={(session) => {
            setRetrySession(null);
            setPayment(session.payment);
            router.replace(`/payments/status/${session.payment._id}`);
            setPolls(0);
          }}
        />
      )}

      <PaymentOutcomeActions
        payment={payment}
        bookingHref={`/payments/${payment.bookingType}/${payment.bookingId}`}
      />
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
  const ok = status === "succeeded" || status === "refunded";
  const bad = status === "failed" || status === "refund_failed";
  return (
    <m.span
      key={status}
      initial={ok ? { scale: 0.85, opacity: 0 } : { opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={
        ok
          ? { type: "spring", duration: 0.45, bounce: 0.28 }
          : { duration: 0.18, ease: [0.23, 1, 0.32, 1] }
      }
      className={cn(
        "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border",
        ok && "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]",
        bad && "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]",
        !ok && !bad && "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--status-hold)]"
      )}
      aria-hidden="true"
    >
      {ok ? (
        <m.span
          initial={{ scale: 0.72, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 460, damping: 22, delay: 0.08 }}
          className="inline-flex items-center justify-center"
        >
          <CheckIcon className="h-6 w-6" />
        </m.span>
      ) : bad ? (
        <DangerCircleIcon className="h-6 w-6" />
      ) : (
        <ClockIcon className="h-6 w-6 animate-pulse" />
      )}
    </m.span>
  );
}

function headline(status: PaymentRecord["status"]) {
  return {
    succeeded: "Payment confirmed",
    failed: "Payment didn’t go through",
    refund_pending: "Refund pending",
    refund_failed: "Refund failed",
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
      return p.failureReason
        ? `${p.failureReason}. Your booking hasn’t been confirmed.`
        : "Your booking hasn’t been confirmed. You can try again while it’s still available.";
    case "refunded":
      return p.failureReason
        ? `${p.failureReason}. The full amount is being returned to your card.`
        : "This payment has been returned to your card.";
    default:
      return "We’re checking the result with our payment provider. This page updates automatically.";
  }
}
