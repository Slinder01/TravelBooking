import Link from "next/link";
import { HotelModeratorDashboard } from "@/components/hotels/hotel-moderator-dashboard";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchHotelsForSearch } from "@/lib/hotels-server";

async function ModeratorLoader() {
  const hotels = await fetchHotelsForSearch();
  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div className="space-y-1">
          <Link href="/hotels" className="text-sm text-[var(--muted)] inline-block">
            Back to Hotels Search
          </Link>
          <h1 className="text-3xl sm:text-4xl font-normal tracking-tight">
            Hotel Moderator Console
          </h1>
        </div>
      </div>

      <HotelModeratorDashboard initialHotels={hotels} />
    </section>
  );
}

export default function HotelManagePage() {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<div className="p-10">Loading moderator console...</div>}>
        <ModeratorLoader />
      </SuspenseReveal>
    </PageTransition>
  );
}