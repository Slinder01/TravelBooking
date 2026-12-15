import Link from "next/link";
import { HotelModeratorDashboard } from "@/components/hotels/hotel-moderator-dashboard";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchAllHotelsServer } from "@/lib/hotels-server";
import { fetchSessionUserServer } from "@/lib/moderator-airline-server";

async function ModeratorLoader() {
  const sessionUser = await fetchSessionUserServer();

  if (
    !sessionUser ||
    (sessionUser.role !== "HOTEL_MODERATOR" && sessionUser.role !== "ADMINISTRATOR")
  ) {
    return (
      <div className="max-w-md mx-auto my-24 p-8 border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white text-center space-y-4">
        <ShieldCheckIcon className="w-12 h-12 text-[var(--terracotta)] mx-auto" />
        <h1 className="text-xl font-bold text-[var(--ink)]">Partner Access Required</h1>
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          The Hospitality Studio is reserved for verified hotel partners and platform administrators.
        </p>
        <div className="pt-2 flex flex-col gap-2">
          <Link
            href={`/login?returnTo=${encodeURIComponent("/hotels/manage")}`}
            className="inline-block px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
          >
            Sign In with Partner Credentials
          </Link>
          <Link
            href="/hotels"
            className="text-xs text-[var(--muted)] hover:text-[var(--ink)] transition-colors underline pt-2"
          >
            Browse Voya Hotels
          </Link>
        </div>
      </div>
    );
  }

  const allHotels = await fetchAllHotelsServer();
  const hotels =
    sessionUser.role === "ADMINISTRATOR"
      ? allHotels
      : allHotels.filter(
          (h) =>
            (sessionUser.hotelId && h._id === sessionUser.hotelId) ||
            (h.moderatorId && String(h.moderatorId) === sessionUser.id)
        );
  return (
    <HotelModeratorDashboard
      initialHotels={hotels}
      assignedHotelId={sessionUser.hotelId ?? undefined}
      currentUserRole={sessionUser.role}
    />
  );
}

function ModeratorSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-14 space-y-8 animate-pulse flex-1 w-full">
      <div className="h-14 bg-[var(--panel-gray)] w-80" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="h-24 bg-[var(--panel-gray)]" />
        <div className="h-24 bg-[var(--panel-gray)]" />
        <div className="h-24 bg-[var(--panel-gray)]" />
        <div className="h-24 bg-[var(--panel-gray)]" />
      </div>
      <div className="h-96 bg-[var(--panel-gray)] rounded-none rounded-br-[28px]" />
    </div>
  );
}

export default function HotelManagePage() {
  return (
    <PageTransition>
      <main className="flex-1 w-full">
        <SuspenseReveal fallback={<ModeratorSkeleton />}>
          <ModeratorLoader />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
