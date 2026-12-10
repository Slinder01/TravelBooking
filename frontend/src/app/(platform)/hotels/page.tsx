import { HotelsSearchClient } from "@/components/hotels/hotels-search-client";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchHotelsForSearch } from "@/lib/hotels-server";
import { HotelSearchParams } from "@/types/hotels";

type RawSearchParams = Record<string, string | string[] | undefined>;

function readParam(params: RawSearchParams, key: string): string | undefined {
  const val = params[key];
  return Array.isArray(val) ? val[0] : val;
}

function readNumberParam(
  params: RawSearchParams,
  key: string
): number | undefined {
  const raw = readParam(params, key);
  if (!raw) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

async function HotelsSearchLoader({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;

  const filters: HotelSearchParams = {
    destination: readParam(resolved, "destination") || readParam(resolved, "city"),
    city: readParam(resolved, "city"),
    checkIn: readParam(resolved, "checkIn"),
    checkOut: readParam(resolved, "checkOut"),
    guests: readNumberParam(resolved, "guests"),
    rooms: readNumberParam(resolved, "rooms"),
    minPrice: readNumberParam(resolved, "minPrice"),
    maxPrice: readNumberParam(resolved, "maxPrice"),
    minRating: readNumberParam(resolved, "minRating"),
    sortBy: readParam(resolved, "sortBy") || "rating_desc",
  };

  const hotels = await fetchHotelsForSearch(filters);
  const searchKey = JSON.stringify(filters);

  return (
    <HotelsSearchClient
      key={searchKey}
      initialFilters={filters}
      initialHotels={hotels}
    />
  );
}

function HotelsSearchSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6 animate-pulse">
      <div className="h-12 w-72 bg-[var(--panel-gray)]" />
      <div className="h-44 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
      <div className="h-44 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
    </div>
  );
}

export default function HotelsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<HotelsSearchSkeleton />}>
        <HotelsSearchLoader searchParams={searchParams} />
      </SuspenseReveal>
    </PageTransition>
  );
}