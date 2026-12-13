import { PaymentHistory } from "@/components/payments/payment-history";
import { fetchPaymentHistory } from "@/lib/payments-server";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { BookingDetailClient } from "@/components/bookings/booking-detail-client";
import { fetchETicketServer, fetchFlightBookingServer } from "@/lib/flight-bookings-server";
import { ArrowLeftIcon, ShieldCheckIcon } from "@/components/ui/icons";

interface BookingDetailPageProps {
  params: Promise<{ id: string }>;
}

async function BookingDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bookingRes = await fetchFlightBookingServer(id);

  if (!bookingRes.success) {
    if (bookingRes.reason === "unauthorized") {
      return (
        <div className="max-w-md mx-auto my-20 p-8 border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white text-center space-y-4">
          <ShieldCheckIcon className="w-10 h-10 text-[var(--terracotta)] mx-auto" />
          <h1 className="text-xl font-bold text-[var(--ink)]">Sign in to View Booking</h1>
          <p className="text-xs text-[var(--muted)]">An active traveler account is required to view booking manifests and e-tickets.</p>
          <Link
            href={`/login?returnTo=${encodeURIComponent(`/bookings/flights/${id}`)}`}
            transitionTypes={["nav-forward"]}
            className="inline-block px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
          >
            Sign In with Voya
          </Link>
        </div>
      );
    }

    return (
      <div className="max-w-md mx-auto my-20 p-8 border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white text-center space-y-4">
        <h1 className="text-xl font-bold text-[var(--ink)]">Booking Not Found</h1>
        <p className="text-xs text-[var(--muted)]">The requested booking does not exist or you do not have permission to view it.</p>
        <Link
          href="/bookings/flights"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2 px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Back to Bookings</span>
        </Link>
      </div>
    );
  }

  const booking = bookingRes.booking;
  let eTicket = null;
  if (booking.status === "CONFIRMED") {
    const eTicketRes = await fetchETicketServer(id);
    if (eTicketRes.success) {
      eTicket = eTicketRes.eTicket;
    }
  }

  const history = await fetchPaymentHistory("flight", id);
  return <>
    <BookingDetailClient initialBooking={booking} initialETicket={eTicket} />
    {history.ok && history.data.refunds.length > 0 && (
      <div className="mx-auto w-full max-w-3xl px-6 pb-12">
        <PaymentHistory history={history.data} />
      </div>
    )}
  </>;
}

function BookingDetailSkeleton() {
  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-12 lg:px-[60px] py-10 space-y-8 animate-pulse">
      <div className="flex items-center justify-between pb-4 border-b border-[var(--rule)]">
        <div className="h-5 w-40 bg-[var(--panel-gray)]" />
        <div className="h-7 w-32 bg-[var(--panel-gray)] rounded-full" />
      </div>
      <div className="max-w-2xl mx-auto h-[460px] border border-[var(--rule)] rounded-none rounded-br-[25px] bg-[var(--panel-gray)]/45" />
    </div>
  );
}

export default function BookingDetailPage({ params }: BookingDetailPageProps) {
  return (
    <PageTransition>
      <main className="flex-1">
        <SuspenseReveal fallback={<BookingDetailSkeleton />}>
          <BookingDetailContent params={params} />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
