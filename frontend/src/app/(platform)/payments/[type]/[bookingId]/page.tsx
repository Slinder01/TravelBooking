import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { btnPrimary, Notice, pageInset, SignInPrompt } from "@/components/ui/voya-ui";
import { BookingSummaryPanel, PaymentCheckout } from "@/components/payments/payment-checkout";
import { PaymentHistory } from "@/components/payments/payment-history";
import { fetchBookingPolicies, fetchBookingSummary, fetchPaymentHistory } from "@/lib/payments-server";
import { cn } from "@/lib/utils";
import type { BookingType } from "@/types/payments";

export const metadata: Metadata = { title: "Payment · Voya", robots: { index: false } };

type Params = Promise<{ type: string; bookingId: string }>;

function CheckoutLoadError({
  status,
  bookingType,
  returnTo,
}: {
  status: number;
  bookingType: BookingType;
  returnTo: string;
}) {
  if (status === 401) {
    return (
      <SignInPrompt
        eyebrow="Payments"
        returnTo={returnTo}
        message="Sign in to pay for your booking."
      />
    );
  }
  const missing = status === 403 || status === 404 || status === 400;
  return (
    <main className={cn(pageInset, "flex-1 py-20")}>
      <p className="mb-4 text-sm text-[var(--muted)]">Payments</p>
      <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">
        {missing ? "We couldn’t find this booking." : "We couldn’t load your booking."}
      </h1>
      <Notice tone={missing ? "info" : "error"} className="mt-6 max-w-xl">
        {missing
          ? "It may have expired, or it belongs to another account."
          : "The booking service didn’t respond. Please try again in a moment."}
      </Notice>
      <Link
        href={bookingType === "hotel" ? "/hotels" : "/flights"}
        className={cn(btnPrimary, "mt-8")}
      >
        {bookingType === "hotel" ? "Browse hotels" : "Search flights"}
      </Link>
    </main>
  );
}

/** Payment checkout (PAY-01, PAY-02): Dynamic SSR for the user's booking, client components for Stripe. */
async function CheckoutLoader({ params }: { params: Params }) {
  const { type, bookingId } = await params;
  if (type !== "flight" && type !== "hotel") notFound();
  const bookingType = type as BookingType;

  const [summary, policies, history] = await Promise.all([
    fetchBookingSummary(bookingType, bookingId),
    fetchBookingPolicies(bookingType, bookingId),
    fetchPaymentHistory(bookingType, bookingId),
  ]);

  if (!summary.ok) {
    return (
      <CheckoutLoadError
        status={summary.status}
        bookingType={bookingType}
        returnTo={`/payments/${type}/${bookingId}`}
      />
    );
  }

  return (
    <main className={cn(pageInset, "flex-1 py-10 sm:py-14")}>
      <div className="border-b border-[var(--ink)] pb-8">
        <p className="mb-4 text-sm text-[var(--muted)]">
          Payments / {bookingType === "flight" ? "Flight" : "Hotel"}
        </p>
        <h1 className="text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">
          Review and pay
        </h1>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-[60px]">
        <div className="min-w-0 space-y-10">
          <PaymentCheckout
            summary={summary.data}
            policies={policies.ok ? policies.data : null}
            history={history.ok ? history.data : null}
          />
          {history.ok && <PaymentHistory history={history.data} />}
        </div>
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <BookingSummaryPanel summary={summary.data} />
        </aside>
      </div>
    </main>
  );
}

export default function PaymentCheckoutPage({ params }: { params: Params }) {
  return (
    <PageTransition>
      <SuspenseReveal
        fallback={
          <main className={cn(pageInset, "flex-1 animate-pulse py-14")}>
            <div className="h-24 w-2/3 bg-[var(--panel-gray)]" />
            <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px]">
              <div className="h-80 bg-[var(--panel-gray)]" />
              <div className="h-64 bg-[var(--panel-gray)]" />
            </div>
          </main>
        }
      >
        <CheckoutLoader params={params} />
      </SuspenseReveal>
    </PageTransition>
  );
}
