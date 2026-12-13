import { HotelHistory } from "@/components/bookings/hotel-history";
import Link from "next/link";
import { ArrowUpRightIcon, BuildingsIcon } from "@/components/ui/icons";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchUserHotelBookingsServer } from "@/lib/bookings-server";

async function HotelBookingsListLoader() {
  const bookings = await fetchUserHotelBookingsServer();

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)]">
            My Hotel Bookings
          </h1>
          <p className="text-sm text-[var(--muted)] tabular-nums">
            {bookings.length} {bookings.length === 1 ? "reservation" : "reservations"}
          </p>
        </div>
        <Link
          href="/hotels"
          className="h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors group"
        >
          <span>Search Hotels</span>
          <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="border border-[var(--rule)] bg-white p-10 rounded-none rounded-br-[28px] text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] mx-auto flex items-center justify-center text-[var(--ink)]">
            <BuildingsIcon className="w-5 h-5" />
          </div>
          <p className="text-base font-bold text-[var(--ink)]">No hotel reservations yet</p>
          <p className="text-sm text-[var(--muted)]">
            Sign in and select rooms on a hotel page to create your first stay.
          </p>
        </div>
      ) : (
        <HotelHistory bookings={bookings} />
      )}
    </section>
  );
}

export default function HotelBookingsPage() {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<div className="p-10">Loading bookings...</div>}>
        <HotelBookingsListLoader />
      </SuspenseReveal>
    </PageTransition>
  );
}