import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { SearchIcon } from "@/components/ui/icons";
import { ItineraryCard, ItineraryGridSkeleton } from "@/components/itineraries/itinerary-card";
import { btnOutline, btnPrimary, EmptyState, inputClass, Notice, PageIntro, pageInset } from "@/components/itineraries/itinerary-ui";
import { Pagination } from "@/components/itineraries/pagination";
import { searchPublicItineraries } from "@/lib/itineraries-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Travel itineraries · Voya",
  description: "Browse day-by-day itineraries shared by Voya travelers and copy one to plan your own trip.",
};

type RawSearchParams = Record<string, string | string[] | undefined>;
const read = (p: RawSearchParams, k: string) => (Array.isArray(p[k]) ? p[k]?.[0] : (p[k] as string | undefined));

/** Public itinerary search: rendered on every request (Dynamic SSR) because results depend on the query. */
async function PublicResults({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const q = read(params, "q")?.trim() || undefined;
  const country = read(params, "country")?.trim() || undefined;
  const sort = read(params, "sort") === "oldest" ? "oldest" : "newest";
  const page = Math.max(1, Number(read(params, "page")) || 1);

  const result = await searchPublicItineraries({ q, country, sort, page });

  return (
    <>
      <form action="/itineraries" className="mt-10 grid gap-3 sm:grid-cols-[2fr_1fr_160px_auto]">
        <label className="relative">
          <span className="sr-only">Search itineraries</span>
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input name="q" defaultValue={q} placeholder="Search by title or country" className={cn(inputClass, "pl-11")} />
        </label>
        <label>
          <span className="sr-only">Country</span>
          <input name="country" defaultValue={country} placeholder="Country" className={inputClass} />
        </label>
        <label>
          <span className="sr-only">Sort</span>
          <select name="sort" defaultValue={sort} className={inputClass}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
        <button type="submit" className={btnPrimary}>Search</button>
      </form>

      <div className="mt-10">
        {!result.ok ? (
          <Notice tone="error">
            {result.status === 0
              ? "We couldn’t reach the itinerary service. Please try again in a moment."
              : "Your search couldn’t be completed. Check the filters and try again."}
          </Notice>
        ) : result.data.items.length === 0 ? (
          <EmptyState title={q || country ? "No itineraries match your search" : "No public itineraries yet"}>
            {q || country ? (
              <Link href="/itineraries" className={cn(btnOutline, "mt-4")}>Clear filters</Link>
            ) : (
              "Itineraries appear here when travelers choose to share them."
            )}
          </EmptyState>
        ) : (
          <>
            <p className="mb-5 text-sm text-[var(--muted)] tabular-nums">
              {result.data.total} {result.data.total === 1 ? "itinerary" : "itineraries"}
            </p>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.data.items.map((item) => (
                <ItineraryCard key={item._id} itinerary={item} href={`/itineraries/public/${item._id}`} />
              ))}
            </div>
            <Pagination basePath="/itineraries" params={{ q, country, sort }} page={result.data.page} total={result.data.total} limit={result.data.limit} />
          </>
        )}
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
