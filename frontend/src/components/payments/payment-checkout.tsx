"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import { ClockIcon, RestartIcon } from "@/components/ui/icons";
import { btnOutline, btnPrimary, Notice } from "@/components/ui/voya-ui";
import { paymentsApi, PaymentApiError } from "@/lib/payments-api";
import { formatDateTime, formatPaymentAmount } from "@/lib/payment-format";
import { cn } from "@/lib/utils";
import type {
  BookingPaymentHistory,
  BookingPolicies,
  PaymentBookingSummary,
  PaymentInit,
} from "@/types/payments";
import { StripePaymentForm } from "./stripe-payment-form";

interface PaymentCheckoutProps {
  summary: PaymentBookingSummary;
  policies: BookingPolicies | null;
  history: BookingPaymentHistory | null;
}

const PAYABLE = ["PENDING_PAYMENT", "PAYMENT_FAILED", "PENDING"];

function HoldCountdownBanner({
  bookingType,
  secondsLeft,
  holdExpired,
}: {
  bookingType: "flight" | "hotel";
  secondsLeft: number;
  holdExpired: boolean;
}) {
  const itemLabel = bookingType === "hotel" ? "room" : "seats";
  const prefixLabel = bookingType === "hotel" ? "Room held for " : "Seats held for ";
  return (
    <div
      className={cn(
        "flex items-center gap-3 border px-4 py-3 text-sm",
        holdExpired
          ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]"
          : "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--ink)]"
      )}
      role="status"
    >
      <ClockIcon className="h-4 w-4 shrink-0" />
      {holdExpired ? (
        <span>
          Your {itemLabel} hold has expired and the {itemLabel} was released. Please start a new{" "}
          {bookingType === "hotel" ? "reservation." : "booking."}
        </span>
      ) : (
        <span>
          {prefixLabel}
          <strong className="tabular-nums">{formatCountdown(secondsLeft)}</strong>. Complete payment
          before the hold ends.
        </span>
      )}
    </div>
  );
}

function getBlockedCheckoutNotice(
  summary: PaymentBookingSummary,
  latestId?: string,
  latestSucceeded?: boolean
) {
  const status = summary.status.toUpperCase();
  if (latestSucceeded || status === "CONFIRMED") {
    return (
      <Notice tone="success">
        This booking is paid and confirmed{summary.reference ? ` (reference ${summary.reference})` : ""}.
        {latestId && (
          <>
            {" "}
            <Link href={`/payments/status/${latestId}`} className="font-semibold underline underline-offset-4">
              View payment
            </Link>
          </>
        )}
      </Notice>
    );
  }
  if (status === "HELD") {
    return (
      <Notice tone="hold">
        Your seats are held, but traveler details haven’t been added yet. Complete the passenger step of your flight checkout, then return here to pay.
      </Notice>
    );
  }
  if (!PAYABLE.includes(status)) {
    return (
      <Notice tone="info">
        This booking is {summary.status.toLowerCase().replace(/_/g, " ")} and can’t be paid.
      </Notice>
    );
  }
  return null;
}

function PaymentPolicyConsent({
  bookingType,
  policies,
  currency,
  accepted,
  alreadyAccepted,
  policiesAcceptedAt,
  locked,
  onChange,
}: {
  bookingType: "flight" | "hotel";
  policies: BookingPolicies | null;
  currency: string;
  accepted: boolean;
  alreadyAccepted: boolean;
  policiesAcceptedAt?: string | null;
  locked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <section>
      <h2 className="text-[22px] font-bold tracking-[-0.01em]">Before you pay</h2>
      <PolicyDetails type={bookingType} policies={policies} currency={currency} />
      <EditorialCheckbox
        checked={accepted}
        onChange={onChange}
        disabled={alreadyAccepted || locked}
        className={cn("mt-5", alreadyAccepted && "text-[var(--muted)]")}
      >
        <span className="text-sm leading-snug">
          I have read and accept the{" "}
          {bookingType === "flight" ? "airline’s baggage and cancellation" : "hotel’s cancellation"}{" "}
          policy for this booking.
          {alreadyAccepted && policiesAcceptedAt && (
            <> Accepted on {formatDateTime(policiesAcceptedAt)}.</>
          )}
        </span>
      </EditorialCheckbox>
    </section>
  );
}

function PaymentActionSection({
  session,
  accepted,
  busy,
  holdExpired,
  ctaLabel,
  onStartPayment,
  onBack,
  onConfirmed,
}: {
  session: PaymentInit | null;
  accepted: boolean;
  busy: boolean;
  holdExpired: boolean;
  ctaLabel: string;
  onStartPayment: () => void;
  onBack: () => void;
  onConfirmed: (paymentId: string) => void;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {!session ? (
        <m.div
          key="payment-cta"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
        >
          <button
            type="button"
            onClick={onStartPayment}
            disabled={!accepted || busy || holdExpired}
            className={cn(btnPrimary, "w-full sm:w-auto inline-flex items-center gap-2")}
          >
            {busy && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{ctaLabel}</span>
          </button>
        </m.div>
      ) : (
        <m.section
          key="payment-stripe"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className="border border-[var(--ink)] rounded-none rounded-br-[25px] bg-white p-5 sm:p-6"
        >
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 className="text-[22px] font-bold tracking-[-0.01em]">Payment details</h2>
            <button type="button" onClick={onBack} className={cn(btnOutline, "h-9 px-4 text-xs")}>
              Back
            </button>
          </div>
          <StripePaymentForm
            clientSecret={session.clientSecret!}
            paymentId={session.payment._id}
            amount={session.payment.amount}
            currency={session.payment.currency}
            onConfirmed={() => onConfirmed(session.payment._id)}
          />
        </m.section>
      )}
    </AnimatePresence>
  );
}

export function PaymentCheckout({ summary, policies, history }: PaymentCheckoutProps) {
  const router = useRouter();
  const latest = history?.payments[0];
  const alreadyAccepted = Boolean(history?.policiesAcceptedAt);

  const [accepted, setAccepted] = useState(alreadyAccepted);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [session, setSession] = useState<PaymentInit | null>(null);
  const secondsLeft = useCountdown(summary.holdExpiresAt);
  const holdExpired = secondsLeft !== null && secondsLeft <= 0;

  const blockedNotice = getBlockedCheckoutNotice(
    summary,
    latest?._id,
    latest?.status === "succeeded"
  );
  if (blockedNotice) return blockedNotice;

  async function startPayment() {
    setBusy(true);
    setError("");
    try {
      if (!alreadyAccepted) await paymentsApi.acceptPolicies(summary.type, summary.id);
      const init =
        latest?.status === "failed"
          ? await paymentsApi.retry(latest._id)
          : await paymentsApi.create(summary.type, summary.id);
      if (!init.clientSecret) throw new Error("The payment couldn’t be started. Please try again.");
      setSession(init);
    } catch (err) {
      if (err instanceof PaymentApiError && err.status === 401) {
        router.push(`/login?returnTo=${encodeURIComponent(`/payments/${summary.type}/${summary.id}`)}`);
        return;
      }
      setError(err instanceof Error ? err.message : "The payment couldn’t be started. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const ctaLabel = busy
    ? "Preparing secure payment…"
    : latest?.status === "failed"
      ? "Try payment again"
      : "Continue to payment";

  return (
    <div className="space-y-8">
      {secondsLeft !== null && (
        <HoldCountdownBanner
          bookingType={summary.type}
          secondsLeft={secondsLeft}
          holdExpired={holdExpired}
        />
      )}

      {latest?.status === "failed" && !session && (
        <Notice tone="error">
          Your last payment attempt didn’t go through{latest.failureReason ? `: ${latest.failureReason}` : "."} You can try again below.
        </Notice>
      )}

      <PaymentPolicyConsent
        bookingType={summary.type}
        policies={policies}
        currency={summary.total?.currency || "EGP"}
        accepted={accepted}
        alreadyAccepted={alreadyAccepted}
        policiesAcceptedAt={history?.policiesAcceptedAt}
        locked={Boolean(session)}
        onChange={setAccepted}
      />

      {error && <Notice tone="error">{error}</Notice>}

      <PaymentActionSection
        session={session}
        accepted={accepted}
        busy={busy}
        holdExpired={holdExpired}
        ctaLabel={ctaLabel}
        onStartPayment={startPayment}
        onBack={() => setSession(null)}
        onConfirmed={(id) => router.push(`/payments/status/${id}`)}
      />
    </div>
  );
}

function PolicyDetails({
  type,
  policies,
  currency,
}: {
  type: "flight" | "hotel";
  policies: BookingPolicies | null;
  currency: string;
}) {
  if (!policies) return <p className="mt-3 text-sm text-[var(--muted)]">The booking policy couldn’t be loaded. Please refresh before paying.</p>;

  if (type === "flight") {
    const snap = policies.policySnapshot ?? {};
    const hours = policies.freeCancellationHours ?? snap.freeCancellationHours;
    const percent = policies.refundPercentage ?? snap.refundPercentage;
    const flightTiers = Array.isArray(snap.tiers) && snap.tiers.length > 0
      ? [...snap.tiers].sort((a, b) => b.hoursBefore - a.hoursBefore)
      : [];
    const cancellationRows: [string, string][] =
      flightTiers.length > 0
        ? flightTiers.map((t) => [
            `Cancel ${t.hoursBefore}+ hours before departure`,
            `${t.refundPercentage ?? t.refundPercent ?? 0}% refunded`,
          ])
        : ([
            hours !== undefined && ["Free cancellation", `Up to ${hours} hours before departure`],
            percent !== undefined && ["Later cancellations", `${percent}% of the fare is refunded`],
          ].filter(Boolean) as [string, string][]);
    const baggageRows = [
      snap.cabinBagAllowanceKg !== undefined && ["Cabin baggage", `${snap.cabinBagAllowanceKg} kg`],
      snap.checkedBagAllowanceKg !== undefined && ["Checked baggage", `${snap.checkedBagAllowanceKg} kg`],
      snap.extraBagPrice != null
        ? ["Extra checked bag", `${formatPaymentAmount(snap.extraBagPrice, currency)} per bag`]
        : snap.excessBagFeePerKg !== undefined && [
            "Excess baggage",
            `${formatPaymentAmount(snap.excessBagFeePerKg, currency)} per kg`,
          ],
    ].filter(Boolean) as [string, string][];
    return <PolicyTable rows={[...cancellationRows, ...baggageRows]} />;
  }

  const tiers = [...(policies.cancellationPolicy ?? [])].sort((a, b) => b.hoursBefore - a.hoursBefore);
  return (
    <>
      {policies.policySummary && <p className="mt-3 text-sm leading-snug">{policies.policySummary}</p>}
      <PolicyTable
        rows={
          tiers.length
            ? tiers.map((t) => [`Cancel ${t.hoursBefore}+ hours before check-in`, `${t.refundPercent}% refunded`])
            : [["Cancellation", "This reservation is non-refundable"]]
        }
      />
    </>
  );
}

function PolicyTable({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return <p className="mt-3 text-sm text-[var(--muted)]">No additional policy applies to this booking.</p>;
  return (
    <dl className="mt-4 divide-y divide-[var(--rule)] border-y border-[var(--rule)] text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-6 py-2.5">
          <dt className="text-[var(--muted)]">{k}</dt>
          <dd className="text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function useCountdown(expiresAt?: string) {
  const target = expiresAt ? new Date(expiresAt).getTime() : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  return target ? Math.max(0, Math.floor((target - now) / 1000)) : null;
}

function formatCountdown(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function BookingSummaryPanel({ summary }: { summary: PaymentBookingSummary }) {
  return (
    <section className="border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white overflow-hidden">
      <header className="border-b border-[var(--rule)] px-5 py-4">
        <p className="text-xs text-[var(--muted)]">Booking summary</p>
        <h2 className="mt-1 text-[22px] font-bold leading-tight tracking-[-0.01em]">{summary.title}</h2>
      </header>
      <dl className="space-y-2.5 px-5 py-4 text-sm">
        {summary.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-4">
            <dt className="text-[var(--muted)]">{l.label}</dt>
            <dd className="text-right tabular-nums">{l.value}</dd>
          </div>
        ))}
      </dl>
      {summary.total && (
        <div className="flex items-baseline justify-between border-t border-[var(--ink)] px-5 py-4">
          <span className="text-sm font-semibold">Total</span>
          <span className="text-[29.5px] font-bold leading-none tracking-[-0.01em] tabular-nums">
            {formatPaymentAmount(summary.total.amount, summary.total.currency)}
          </span>
        </div>
      )}
    </section>
  );
}
