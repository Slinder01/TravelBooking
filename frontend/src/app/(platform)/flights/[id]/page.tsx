import { ArrowLeftIcon } from "@/components/ui/icons";
import { FlightsReturnLink } from "@/components/flights/flights-back-link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchFlightByIdServer } from "@/lib/flights-server";
import { FlightDetailClient } from "@/components/flights/flight-detail-client";
import { CabinClass } from "@/types/flights";

type RawSearchParams = Record<string, string | string[] | undefined>;

interface FlightDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}

function readSingleParam(sp: RawSearchParams, key: string): string | undefined {
  const val = sp[key];
  return Array.isArray(val) ? val[0] : val;
}

const VALID_CABINS = new Set<CabinClass>(["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"]);

function FlightDetailSkeleton() {
  return (
    <div className="w-full bg-white rounded-none rounded-br-[25px] border border-[var(--rule)] p-6 sm:p-10 animate-pulse space-y-8">
      <div className="flex items-center justify-between pb-6 border-b border-[var(--rule)]">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-[var(--panel-gray)] rounded-none rounded-br-[10px]" />
          <div className="space-y-2">
            <div className="w-36 h-5 bg-[var(--panel-gray)]" />
            <div className="w-24 h-3 bg-[var(--panel-gray)]" />
          </div>
        </div>
        <div className="w-20 h-6 bg-[var(--panel-gray)] rounded-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-8 border-b border-[var(--rule)]">
        <div className="space-y-2">
          <div className="w-20 h-8 bg-[var(--panel-gray)]" />
          <div className="w-40 h-4 bg-[var(--panel-gray)]" />
        </div>
        <div className="flex items-center justify-center">
          <div className="w-32 h-4 bg-[var(--panel-gray)]" />
        </div>
        <div className="space-y-2 md:text-right flex flex-col md:items-end">
          <div className="w-20 h-8 bg-[var(--panel-gray)]" />
          <div className="w-40 h-4 bg-[var(--panel-gray)]" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 bg-[var(--panel-gray)] border border-[var(--rule)]" />
        ))}
      </div>
    </div>
  );
}

async function FlightDetailLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const flight = await fetchFlightByIdServer(id);

  const rawAdults = Number(readSingleParam(sp, "adults"));
  const rawChildren = Number(readSingleParam(sp, "children"));
  const rawInfants = Number(readSingleParam(sp, "infants"));
  const rawCabin = readSingleParam(sp, "cabinClass") as CabinClass | undefined;

  const initialAdults = Number.isFinite(rawAdults) && rawAdults >= 1 ? Math.min(9, Math.floor(rawAdults)) : 1;
  const initialChildren = Number.isFinite(rawChildren) && rawChildren >= 0 ? Math.min(9 - initialAdults, Math.floor(rawChildren)) : 0;
  const initialInfants = Number.isFinite(rawInfants) && rawInfants >= 0 ? Math.min(initialAdults, Math.floor(rawInfants)) : 0;
  const initialCabinClass = rawCabin && VALID_CABINS.has(rawCabin) ? rawCabin : undefined;

  if (!flight) {
    return (
      <div className="w-full bg-white rounded-none rounded-br-[25px] border border-[var(--rule)] p-8 sm:p-14 text-center space-y-4">
        <h2 className="text-xl sm:text-2xl font-bold text-[var(--ink)] tracking-tight">
          Flight Unavailable
        </h2>
        <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
          The requested flight schedule could not be located or may have been updated.
          Please return to the flights schedule to search for current departures.
        </p>
        <div className="pt-2">
          <FlightsReturnLink
            transitionTypes={["nav-back"]}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--ink)] text-white text-sm font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            <span>Back to Flights</span>
          </FlightsReturnLink>
        </div>
      </div>
    );
  }

  return (
    <FlightDetailClient
      flight={flight}
      initialAdults={initialAdults}
      initialChildren={initialChildren}
      initialInfants={initialInfants}
      initialCabinClass={initialCabinClass}
    />
  );
}

export default function FlightDetailPage({ params, searchParams }: FlightDetailPageProps) {
  return (
    <PageTransition>
      <main className="flex-1 bg-white">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] py-10 sm:py-14">
          <div className="mb-8">
            <FlightsReturnLink
              transitionTypes={["nav-back"]}
              className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
            >
              <div className="w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] group-hover:border-[var(--ink)] transition-colors">
                <ArrowLeftIcon className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
              </div>
              <span>Back to search results</span>
            </FlightsReturnLink>
          </div>

          <SuspenseReveal fallback={<FlightDetailSkeleton />}>
            <FlightDetailLoader params={params} searchParams={searchParams} />
          </SuspenseReveal>
        </div>
      </main>
    </PageTransition>
  );
}
