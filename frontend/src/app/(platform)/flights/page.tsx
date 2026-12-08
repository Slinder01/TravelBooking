import { cookies } from "next/headers";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { FlightsSearchClient } from "@/components/flights/flights-search-client";
import { fetchAirportsServer } from "@/lib/airports-server";
import { fetchFlightsForSearch } from "@/lib/flights-server";
import {
  getDefaultFlightDates,
  LAST_FLIGHT_SEARCH_COOKIE,
  parseFlightSearchQueryString,
} from "@/lib/flight-search-persistence";
import { fetchRouteWeatherServer } from "@/lib/route-weather";
import { CabinClass } from "@/types/flights";

type RawSearchParams = Record<string, string | string[] | undefined>;

function readParam(params: RawSearchParams, key: string): string | undefined {
  const val = params[key];
  return Array.isArray(val) ? val[0] : val;
}

async function FlightsSearchLoader({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;
  const hasExplicitSearchParams = Boolean(
    readParam(resolved, "origin") ||
      readParam(resolved, "destination") ||
      readParam(resolved, "departureDate") ||
      readParam(resolved, "returnDate") ||
      readParam(resolved, "tripType") ||
      readParam(resolved, "passengers") ||
      readParam(resolved, "cabinClass")
  );

  let savedSearch: ReturnType<typeof parseFlightSearchQueryString> = {};
  if (!hasExplicitSearchParams) {
    const cookieStore = await cookies();
    savedSearch = parseFlightSearchQueryString(
      cookieStore.get(LAST_FLIGHT_SEARCH_COOKIE)?.value
    );
  }

  const defaults = getDefaultFlightDates(1, 7);
  const safeSavedDeparture =
    savedSearch.departureDate && savedSearch.departureDate >= defaults.todayIso
      ? savedSearch.departureDate
      : undefined;
  const safeSavedReturn =
    savedSearch.returnDate &&
    savedSearch.returnDate >= (safeSavedDeparture || defaults.departureDate)
      ? savedSearch.returnDate
      : undefined;

  const origin = readParam(resolved, "origin") || savedSearch.origin || "CAI";
  const destination = readParam(resolved, "destination") || savedSearch.destination || "DXB";
  const departureDate = readParam(resolved, "departureDate") || safeSavedDeparture || defaults.departureDate;
  const tripTypeParam =
    (readParam(resolved, "tripType") as "one-way" | "round-trip" | undefined) ||
    savedSearch.tripType;
  const rawReturnDate = readParam(resolved, "returnDate") || safeSavedReturn || undefined;
  const tripType = tripTypeParam || (rawReturnDate ? "round-trip" : "one-way");
  const returnDate = tripType === "round-trip" ? rawReturnDate : undefined;
  const passengers = Math.max(
    1,
    Number(readParam(resolved, "passengers") || savedSearch.passengers || 1)
  );
  const cabinClassParam =
    (readParam(resolved, "cabinClass") as CabinClass) || savedSearch.cabinClass || undefined;

  const [{ outboundFlights, returnFlights }, airports, outboundWeather, returnWeather] =
    await Promise.all([
      fetchFlightsForSearch({
        origin,
        destination,
        departureDate,
        returnDate,
        tripType,
        passengers,
      }),
      fetchAirportsServer(),
      fetchRouteWeatherServer(origin, destination, departureDate),
      returnDate
        ? fetchRouteWeatherServer(destination, origin, returnDate)
        : Promise.resolve(null),
    ]);

  const searchKey = JSON.stringify({
    origin,
    destination,
    departureDate,
    returnDate,
    tripType,
    passengers,
    cabinClassParam,
  });

  return (
    <FlightsSearchClient
      key={searchKey}
      origin={origin}
      destination={destination}
      departureDate={departureDate}
      returnDate={returnDate}
      tripType={tripType}
      passengers={passengers}
      cabinClassParam={cabinClassParam}
      searchKey={searchKey}
      outboundFlights={outboundFlights}
      returnFlights={returnFlights}
      outboundWeather={outboundWeather}
      returnWeather={returnWeather}
      airports={airports}
    />
  );
}

function FlightsSearchSkeleton() {
  return (
    <div className="flex-1 flex flex-col">
      <div className="border-b border-[var(--rule)] py-5 px-4 sm:px-12 lg:px-[60px]">
        <div className="max-w-[1440px] mx-auto h-20 bg-[var(--panel-gray)] animate-pulse" />
      </div>
      <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-8 animate-pulse">
        <div className="space-y-3 pb-8 border-b border-[var(--rule)]">
          <div className="h-12 w-72 bg-[var(--panel-gray)]" />
          <div className="h-4 w-40 bg-[var(--panel-gray)]" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-[60px]">
          <div className="hidden lg:block lg:col-span-3 h-96 bg-[var(--panel-gray)]" />
          <div className="lg:col-span-9 space-y-5">
            <div className="h-12 bg-[var(--panel-gray)]" />
            <div className="h-56 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
            <div className="h-56 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FlightsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<FlightsSearchSkeleton />}>
        <FlightsSearchLoader searchParams={searchParams} />
      </SuspenseReveal>
    </PageTransition>
  );
}
