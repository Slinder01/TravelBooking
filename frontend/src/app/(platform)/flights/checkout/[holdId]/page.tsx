import Link from "next/link";
import { redirect } from "next/navigation";
import { FlightsReturnLink } from "@/components/flights/flights-back-link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { CheckoutClient } from "@/components/bookings/checkout-client";
import { fetchFlightBookingServer } from "@/lib/flight-bookings-server";
import { ArrowLeftIcon, ShieldCheckIcon } from "@/components/ui/icons";

interface FlightCheckoutPageProps {
  params: Promise<{ holdId: string }>;
}

async function CheckoutContent({ params }: { params: Promise<{ holdId: string }> }) {
  const { holdId } = await params;
  const result = await fetchFlightBookingServer(holdId);

  if (!result.success) {
    if (result.reason === "unauthorized") {
      return (
        <div className="max-w-md mx-auto my-20 p-8 border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white text-center space-y-4">
          <ShieldCheckIcon className="w-10 h-10 text-[var(--terracotta)] mx-auto" />
          <h1 className="text-xl font-bold text-[var(--ink)]">Sign in to Complete Reservation</h1>
          <p className="text-xs text-[var(--muted)]">An active traveler account is required to finalize passenger manifests and payments.</p>
          <Link
            href={`/login?returnTo=${encodeURIComponent(`/flights/checkout/${holdId}`)}`}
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
        <h1 className="text-xl font-bold text-[var(--ink)]">Reservation Not Found</h1>
        <p className="text-xs text-[var(--muted)]">The requested seat hold ID is invalid, was cancelled, or belongs to another account.</p>
        <FlightsReturnLink
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2 px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Return to Flights</span>
        </FlightsReturnLink>
      </div>
    );
  }

  const { booking } = result;
  if (booking.status === "CONFIRMED") {
    redirect(`/bookings/flights/${booking._id}`);
  }

  return <CheckoutClient initialBooking={booking} />;
}

function CheckoutSkeleton() {
  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-12 lg:px-[60px] pt-8 pb-20 space-y-8 animate-pulse">
      <div className="flex items-center justify-between pb-5 border-b border-[var(--rule)]">
        <div className="h-9 w-36 bg-[var(--panel-gray)] rounded-full" />
        <div className="hidden sm:flex items-center gap-6">
          <div className="h-5 w-32 bg-[var(--panel-gray)]" />
          <div className="h-5 w-40 bg-[var(--panel-gray)]" />
        </div>
        <div className="h-8 w-32 bg-[var(--panel-gray)] rounded-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-2">
            <div className="h-8 w-52 bg-[var(--panel-gray)]" />
            <div className="h-4 w-80 bg-[var(--panel-gray)]" />
          </div>
          <div className="h-[340px] border border-[var(--rule)] rounded-none rounded-br-[25px] bg-[var(--panel-gray)]/45" />
        </div>
        <div className="lg:col-span-4 h-[500px] border border-[var(--rule)] rounded-none rounded-br-[25px] bg-[var(--panel-gray)]/45" />
      </div>
    </div>
  );
}

export default function FlightCheckoutPage({ params }: FlightCheckoutPageProps) {
  return (
    <PageTransition>
      <main className="flex-1">
        <SuspenseReveal fallback={<CheckoutSkeleton />}>
          <CheckoutContent params={params} />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
