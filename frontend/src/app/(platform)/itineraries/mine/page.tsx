import type { Metadata } from "next";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { CreateItineraryForm } from "@/components/itineraries/create-itinerary-form";
import { ItineraryCard, ItineraryGridSkeleton } from "@/components/itineraries/itinerary-card";
import { EmptyState, Notice, PageIntro, pageInset, SignInPrompt } from "@/components/itineraries/itinerary-ui";
import { Pagination } from "@/components/itineraries/pagination";
import { fetchMyItineraries } from "@/lib/itineraries-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "My itineraries · Voya",
  robots: { index: false },
};

type RawSearchParams = Record<string, string | string[] | undefined>;

/** Private list: rendered per request with the user's session cookie (Dynamic SSR). */
async function MyItineraries({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(Array.isArray(params.page) ? params.page[0] : params.page) || 1);
  const result = await fetchMyItineraries(page);

  if (!result.ok && result.status === 401) {
    return <SignInPrompt returnTo="/itineraries/mine" message="Sign in to plan and manage your itineraries." />;
  }

  return (
    <main className={cn(pageInset, "flex-1 py-12 sm:py-16")}>
      <PageIntro
        eyebrow="Your account / Itineraries"
        title="My itineraries"
        description="Plan each day, keep track of costs and see your budget in the currency you prefer."
        aside={<CreateItineraryForm />}
      />
      <div className="mt-10">
        {!result.ok ? (
          <Notice tone="error">
            {result.status === 0 ? "We couldn’t reach the itinerary service. Please try again in a moment." : "Your itineraries couldn’t be loaded. Please refresh the page."}
          </Notice>
        ) : result.data.items.length === 0 ? (
          <EmptyState title="No itineraries yet">
            Create your first trip with “New itinerary”, or copy one from the public collection.
          </EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.data.items.map((item) => (
                <ItineraryCard key={item._id} itinerary={item} href={`/itineraries/${item._id}`} showVisibility />
              ))}
            </div>
            <Pagination basePath="/itineraries/mine" params={{}} page={result.data.page} total={result.data.total} limit={result.data.limit} />
          </>
        )}
      </div>
    </main>
  );
}

export default function MyItinerariesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <PageTransition>
      <SuspenseReveal
        fallback={
          <main className={cn(pageInset, "flex-1 space-y-10 py-12 sm:py-16")}>
            <div className="h-24 w-80 animate-pulse bg-[var(--panel-gray)]" />
            <ItineraryGridSkeleton />
          </main>
        }
      >
        <MyItineraries searchParams={searchParams} />
      </SuspenseReveal>
    </PageTransition>
  );
}
