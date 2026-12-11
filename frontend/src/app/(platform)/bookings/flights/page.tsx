import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { MyBookingsClient } from "@/components/bookings/my-bookings-client";
import { fetchMyBookingsServer } from "@/lib/flight-bookings-server";
import { ShieldCheckIcon } from "@/components/ui/icons";

async function MyBookingsContent() {
  const result = await fetchMyBookingsServer();

  if (!result.success) {
    return (
      <div className="max-w-md mx-auto my-20 p-8 border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white text-center space-y-4">
        <ShieldCheckIcon className="w-10 h-10 text-[var(--terracotta)] mx-auto" />
        <h1 className="text-xl font-bold text-[var(--ink)]">Sign In to View Bookings</h1>
        <p className="text-xs text-[var(--muted)]">An authenticated account is required to view personal itineraries and e-tickets.</p>
        <Link
          href={`/login?returnTo=${encodeURIComponent("/bookings/flights")}`}
          transitionTypes={["nav-forward"]}
          className="inline-block px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
        >
          Sign In with Voya
        </Link>
      </div>
    );
  }

  return <MyBookingsClient initialBookings={result.bookings} />;
}

function MyBookingsSkeleton() {
  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-12 lg:px-[60px] py-12 space-y-8 animate-pulse flex-1">
      <div className="h-10 bg-[var(--panel-gray)] w-64" />
      <div className="h-12 bg-[var(--panel-gray)] w-full" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="h-64 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
        <div className="h-64 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
      </div>
    </div>
  );
}

export default function MyFlightBookingsPage() {
  return (
    <PageTransition>
      <main className="flex-1">
        <SuspenseReveal fallback={<MyBookingsSkeleton />}>
          <MyBookingsContent />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
