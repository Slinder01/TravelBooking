import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { btnOutline, btnPrimary, Notice, pageInset, SignInPrompt } from "@/components/ui/voya-ui";
import { RefundStatusTag } from "@/components/payments/payment-ui";
import { formatDateTime, formatPaymentAmount } from "@/lib/payment-format";
import { fetchRefund } from "@/lib/payments-server";
import { cn } from "@/lib/utils";
import type { RefundRecord } from "@/types/payments";

export const metadata: Metadata = { title: "Refund status · Voya", robots: { index: false } };

type Params = Promise<{ id: string }>;

const EXPLANATIONS: Record<RefundRecord["status"], string> = {
  succeeded: "The refund was sent to the card you paid with. Banks usually show it within 5–10 business days.",
  pending: "Your refund has been requested and is being processed by our payment provider.",
  failed: "The refund couldn’t be sent automatically. Our team will follow up. Keep this page’s reference for support.",
  not_applicable: "Under the policy that applied to this booking, no refund is due for this cancellation.",
};

function policyLines(r: RefundRecord): string[] {
  const p = r.policyApplied;
  if (!p) return [];
  if (p.reason) return [p.reason];
  if (Array.isArray(p.tiers) && p.tiers.length > 0) {
    const milestone = r.bookingType === "flight" ? "departure" : "check-in";
    return [...p.tiers]
      .sort((a, b) => b.hoursBefore - a.hoursBefore)
      .map((t) => {
        const pct = t.refundPercent ?? t.refundPercentage ?? 0;
        return `Cancel ${t.hoursBefore}+ hours before ${milestone}: ${pct}% refunded`;
      });
  }
  const lines: string[] = [];
  if (p.freeCancellationHours !== undefined) lines.push(`Free cancellation up to ${p.freeCancellationHours} hours before departure`);
  if (p.refundPercentage !== undefined) lines.push(`${p.refundPercentage}% refunded for later cancellations`);
  return lines;
}

/** PAY-03: refund status and the policy that determined the amount. */
async function RefundLoader({ params }: { params: Params }) {
  const { id } = await params;
  const res = await fetchRefund(id);

  if (!res.ok) {
    if (res.status === 401) return <SignInPrompt eyebrow="Refunds" returnTo={`/refunds/${id}`} message="Sign in to see your refund." />;
    const missing = res.status === 403 || res.status === 404;
    return (
      <main className={cn(pageInset, "flex-1 py-20")}>
        <p className="mb-4 text-sm text-[var(--muted)]">Refunds</p>
        <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">
          {missing ? "We couldn’t find this refund." : "We couldn’t load this refund."}
        </h1>
        {!missing && <Notice tone="error" className="mt-6 max-w-xl">The payment service didn’t respond. Please refresh in a moment.</Notice>}
        <Link href="/" className={cn(btnPrimary, "mt-8")}>Back to Voya</Link>
      </main>
    );
  }

  const r = res.data;
  const policy = policyLines(r);

  return (
    <main className={cn(pageInset, "flex-1 py-12 sm:py-16")}>
      <p className="mb-6 text-sm text-[var(--muted)]">Refunds / Status</p>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[clamp(34px,3.6vw,52px)] font-bold leading-none tracking-[-0.01em] tabular-nums">
          {formatPaymentAmount(r.amount, r.currency)}
        </h1>
        <RefundStatusTag status={r.status} />
      </div>
      <p className="mt-3 max-w-xl text-[15px] leading-snug text-[var(--muted)]">{EXPLANATIONS[r.status]}</p>

      <dl className="mt-8 max-w-xl divide-y divide-[var(--rule)] border-y border-[var(--rule)] text-sm">
        <div className="flex justify-between gap-6 py-2.5"><dt className="text-[var(--muted)]">Share of amount paid</dt><dd className="tabular-nums">{r.refundPercent}%</dd></div>
        <div className="flex justify-between gap-6 py-2.5"><dt className="text-[var(--muted)]">Booking</dt><dd>{r.bookingType === "flight" ? "Flight booking" : "Hotel reservation"}</dd></div>
        {r.createdAt && <div className="flex justify-between gap-6 py-2.5"><dt className="text-[var(--muted)]">Requested on</dt><dd className="tabular-nums">{formatDateTime(r.createdAt)}</dd></div>}
        <div className="flex justify-between gap-6 py-2.5"><dt className="text-[var(--muted)]">Refund reference</dt><dd className="break-all text-right tabular-nums">{r._id}</dd></div>
      </dl>

      {policy.length > 0 && (
        <section className="mt-8 max-w-xl">
          <h2 className="text-[13px] font-semibold">Policy applied</h2>
          <ul className="mt-2 space-y-1.5 border-l-2 border-[var(--status-alert)] pl-4 text-sm">
            {policy.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      )}

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href={
            r.bookingType === "hotel"
              ? `/hotel-bookings/${r.bookingId}`
              : `/bookings/flights/${r.bookingId}`
          }
          className={btnPrimary}
        >
          {r.bookingType === "hotel" ? "View Hotel Reservation" : "View Flight Booking"}
        </Link>
        <Link href={`/payments/${r.bookingType}/${r.bookingId}`} className={btnOutline}>Booking payment details</Link>
        <Link href={`/payments/status/${r.paymentId}`} className={btnOutline}>Original payment</Link>
      </div>
    </main>
  );
}

export default function RefundStatusPage({ params }: { params: Params }) {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<main className={cn(pageInset, "flex-1 animate-pulse py-16")}><div className="h-16 w-1/3 bg-[var(--panel-gray)]" /><div className="mt-8 h-40 max-w-xl bg-[var(--panel-gray)]" /></main>}>
        <RefundLoader params={params} />
      </SuspenseReveal>
    </PageTransition>
  );
}
