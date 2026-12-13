import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { btnPrimary, Notice, pageInset, SignInPrompt } from "@/components/ui/voya-ui";
import { PaymentHistory } from "@/components/payments/payment-history";
import { PaymentStatusView } from "@/components/payments/payment-status-view";
import { fetchPayment, fetchPaymentHistory } from "@/lib/payments-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Payment status · Voya", robots: { index: false } };

type Params = Promise<{ paymentId: string }>;

/** Payment outcome (PAY-01). Also the Stripe return_url for redirect-based payment methods. */
async function StatusLoader({ params }: { params: Params }) {
  const { paymentId } = await params;
  const payment = await fetchPayment(paymentId);

  if (!payment.ok) {
    if (payment.status === 401) {
      return <SignInPrompt eyebrow="Payments" returnTo={`/payments/status/${paymentId}`} message="Sign in to see your payment." />;
    }
    const missing = payment.status === 403 || payment.status === 404;
    return (
      <main className={cn(pageInset, "flex-1 py-20")}>
        <p className="mb-4 text-sm text-[var(--muted)]">Payments</p>
        <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">
          {missing ? "We couldn’t find this payment." : "We couldn’t load this payment."}
        </h1>
        {!missing && <Notice tone="error" className="mt-6 max-w-xl">The payment service didn’t respond. Please refresh in a moment.</Notice>}
        <Link href="/" className={cn(btnPrimary, "mt-8")}>Back to Voya</Link>
      </main>
    );
  }

  const history = await fetchPaymentHistory(payment.data.bookingType, String(payment.data.bookingId));

  return (
    <main className={cn(pageInset, "flex-1 py-12 sm:py-16")}>
      <p className="mb-6 text-sm text-[var(--muted)]">Payments / Status</p>
      <PaymentStatusView
        initial={payment.data}
        refund={history.ok ? history.data.refunds.find(r => r.paymentId === paymentId) : undefined}
      />
      {history.ok && (
        <div className="mt-14 max-w-2xl">
          <PaymentHistory history={history.data} />
        </div>
      )}
    </main>
  );
}

export default function PaymentStatusPage({ params }: { params: Params }) {
  return (
    <PageTransition>
      <SuspenseReveal
        fallback={
          <main className={cn(pageInset, "flex-1 animate-pulse py-16")}>
            <div className="h-16 w-1/2 bg-[var(--panel-gray)]" />
            <div className="mt-8 h-40 max-w-xl bg-[var(--panel-gray)]" />
          </main>
        }
      >
        <StatusLoader params={params} />
      </SuspenseReveal>
    </PageTransition>
  );
}
