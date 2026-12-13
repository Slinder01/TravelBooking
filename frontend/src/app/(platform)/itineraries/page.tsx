import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { ItineraryCard, ItineraryGridSkeleton } from "@/components/itineraries/itinerary-card";
import { ItinerariesSearchBar } from "@/components/itineraries/itineraries-search-bar";
import { btnOutline, btnPrimary, EmptyState, Notice, PageIntro, pageInset } from "@/components/itineraries/itinerary-ui";
import { Pagination } from "@/components/itineraries/pagination";
import { searchPublicItineraries } from "@/lib/itineraries-server";
import type { ItinerarySummaryItem, Paginated } from "@/types/itineraries";
import type { ServerResult } from "@/lib/backend-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Travel itineraries · Voya",
  description: "Browse day-by-day itineraries shared by Voya travelers and copy one to plan your own trip.",
};

type RawSearchParams = Record<string, string | string[] | undefined>;
const read = (p: RawSearchParams, k: string) => (Array.isArray(p[k]) ? p[k]?.[0] : (p[k] as string | undefined));

function parseQueryParams(params: RawSearchParams) {
  const q = read(params, "q")?.trim() || undefined;
  const country = read(params, "country")?.trim() || undefined;
  const city = read(params, "city");
  const minDays = read(params, "minDays");
  const maxDays = read(params, "maxDays");
  const sort: "newest" | "oldest" = read(params, "sort") === "oldest" ? "oldest" : "newest";
  const page = Math.max(1, Number(read(params, "page")) || 1);
  return { q, country, city, minDays, maxDays, sort, page };
}

function ResultsContent({
  result,
  query,
}: {
  result: ServerResult<Paginated<ItinerarySummaryItem>>;
  query: ReturnType<typeof parseQueryParams>;
}) {
  if (!result.ok) {
    return (
      <Notice tone="error">
        {result.status === 0
          ? "We couldn’t reach the itinerary service. Please try again in a moment."
          : "Your search couldn’t be completed. Check the filters and try again."}
      </Notice>
    );
  }

  const hasFilters = Boolean(
    query.q || query.country || query.city || query.minDays || query.maxDays
  );

  if (result.data.items.length === 0) {
    return (
      <EmptyState title={hasFilters ? "No itineraries match your search" : "No public itineraries yet"}>
        {hasFilters ? (
          <Link href="/itineraries" className={cn(btnOutline, "mt-4")}>
            Clear filters
          </Link>
        ) : (
          "Itineraries appear here when travelers choose to share them."
        )}
      </EmptyState>
    );
  }

  return (
    <>
      <p className="mb-5 text-sm text-[var(--muted)] tabular-nums">
        {result.data.total} {result.data.total === 1 ? "itinerary" : "itineraries"}
      </p>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {result.data.items.map((item) => (
          <ItineraryCard key={item._id} itinerary={item} href={`/itineraries/public/${item._id}`} />
        ))}
      </div>
      <Pagination
        basePath="/itineraries"
        params={{
          q: query.q,
          country: query.country,
          city: query.city,
          minDays: query.minDays,
          maxDays: query.maxDays,
          sort: query.sort,
        }}
        page={result.data.page}
        total={result.data.total}
        limit={result.data.limit}
      />
    </>
  );
}

/** Public itinerary search: rendered on every request (Dynamic SSR) because results depend on the query. */
async function PublicResults({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const query = parseQueryParams(params);
  const result = await searchPublicItineraries(query);

  return (
    <>
      <ItinerariesSearchBar
        key={`${query.q}|${query.country}|${query.city}|${query.minDays}|${query.maxDays}|${query.sort}`}
        initialCity={query.city}
        initialMinDays={query.minDays}
        initialMaxDays={query.maxDays}
        initialQuery={query.q}
        initialCountry={query.country}
        initialSort={query.sort}
      />

      <div className="mt-10">
        <ResultsContent result={result} query={query} />
      </div>
    </>
  );
}

export default function ItinerariesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <PageTransition>
      <main className={cn(pageInset, "flex-1 py-12 sm:py-16")}>
        <PageIntro
          eyebrow="Itineraries"
          title="Trips planned day by day."
          description="Browse itineraries shared by other travelers. Copy one into your account and make it your own."
          aside={<Link href="/itineraries/mine" className={btnPrimary}>My itineraries</Link>}
        />
        <SuspenseReveal fallback={<div className="mt-10 space-y-10"><div className="h-12 animate-pulse bg-[var(--panel-gray)]" /><ItineraryGridSkeleton /></div>} className="block">
          <PublicResults searchParams={searchParams} />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
