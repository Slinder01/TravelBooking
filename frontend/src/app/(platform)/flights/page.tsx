import { cookies } from "next/headers";
import { connection } from "next/server";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { FlightsSearchClient } from "@/components/flights/flights-search-client";
import { fetchAirportsServer } from "@/lib/airports-server";
import { fetchFlightsForSearch, fetchUpcomingFlightsServer } from "@/lib/flights-server";
import {
  addIsoDays,
  getDefaultFlightDates,
  LAST_FLIGHT_SEARCH_COOKIE,
  parseFlightSearchQueryString,
} from "@/lib/flight-search-persistence";
import { parseCabinClassParam } from "@/lib/flights";
import { fetchRouteWeatherServer } from "@/lib/route-weather";
import { Flight } from "@/types/flights";

type RawSearchParams = Record<string, string | string[] | undefined>;

function readParam(params: RawSearchParams, key: string): string | undefined {
  const val = params[key];
  return Array.isArray(val) ? val[0] : val;
}

const IATA_RE = /^[A-Z]{3}$/;

const EXPLICIT_KEYS = [
  "origin",
  "destination",
  "departureDate",
  "returnDate",
  "tripType",
  "passengers",
  "adults",
  "children",
  "infants",
  "cabinClass",
  "browse",
] as const;

function clampInt(raw: string | number | undefined, min: number, max: number, fallback: number): number {
  const parsed = Math.floor(Number(raw ?? fallback) || fallback);
  return Math.min(max, Math.max(min, parsed));
}

function parseIata(raw?: string): string {
  const normalized = raw?.trim().toUpperCase() || "";
  return IATA_RE.test(normalized) ? normalized : "";
}

function parseFlightSearchRequest(resolved: RawSearchParams, cookieValue?: string) {
  const browseAll = readParam(resolved, "browse") === "all";
  const hasExplicit = EXPLICIT_KEYS.some((key) => Boolean(readParam(resolved, key)));
  const savedSearch =
    hasExplicit || browseAll ? {} : parseFlightSearchQueryString(cookieValue);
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

  const explicitOrigin = parseIata(readParam(resolved, "origin"));
  const explicitDestination = parseIata(readParam(resolved, "destination"));

  let origin = "";
  let destination = "";
  if (browseAll) {
    origin = "";
    destination = "";
  } else if (hasExplicit) {
    origin = explicitOrigin;
    destination = explicitDestination;
  } else if (
    savedSearch.origin &&
    savedSearch.destination &&
    savedSearch.origin !== savedSearch.destination
  ) {
    origin = savedSearch.origin;
    destination = savedSearch.destination;
  }

  const hasActiveRouteSearch = Boolean(
    origin && destination && origin !== destination
  );

  const departureDate =
    readParam(resolved, "departureDate") || safeSavedDeparture || defaults.departureDate;
  const tripTypeParam =
    (readParam(resolved, "tripType") as "one-way" | "round-trip" | undefined) ||
    savedSearch.tripType;
  const rawReturnDate = readParam(resolved, "returnDate") || safeSavedReturn || undefined;
  const tripType = tripTypeParam || (rawReturnDate ? "round-trip" : "one-way");
  const returnDate =
    tripType === "round-trip"
      ? rawReturnDate && rawReturnDate >= departureDate
        ? rawReturnDate
        : addIsoDays(departureDate, 7)
      : undefined;

  const adultsParam = readParam(resolved, "adults");
  const childrenParam = readParam(resolved, "children");
  const infantsParam = readParam(resolved, "infants");
  const passengersParam = readParam(resolved, "passengers");
  const hasTyped = Boolean(adultsParam || childrenParam || infantsParam);

  const adults = clampInt(
    adultsParam ??
      (hasTyped ? undefined : passengersParam) ??
      savedSearch.adults ??
      savedSearch.passengers,
    1,
    9,
    1
  );
  const childrenCount =
    hasTyped || savedSearch.children !== undefined
      ? clampInt(childrenParam ?? savedSearch.children, 0, 9 - adults, 0)
      : 0;
  const infants =
    hasTyped || savedSearch.infants !== undefined
      ? clampInt(infantsParam ?? savedSearch.infants, 0, adults, 0)
      : 0;
  const passengers =
    hasTyped || savedSearch.adults !== undefined
      ? Math.min(9, adults + childrenCount)
      : clampInt(passengersParam || savedSearch.passengers, 1, 9, 1);

  const cabinClassParam =
    parseCabinClassParam(readParam(resolved, "cabinClass")) || savedSearch.cabinClass || undefined;

  return {
    origin,
    destination,
    hasActiveRouteSearch,
    departureDate,
    returnDate,
    tripType,
    passengers,
    adults,
    childrenCount,
    infants,
    cabinClassParam,
  };
}

function UnavailableSearchState({ resolved }: { resolved: RawSearchParams }) {
  return (
    <section className="mx-auto max-w-xl px-6 py-24 text-center" role="alert">
      <h1 className="text-2xl font-semibold">Flight search is temporarily unavailable</h1>
      <p className="my-4">We couldn’t check seat availability. Please try again.</p>
      <form action="/flights" method="get">
        {Object.entries(resolved).map(([name, value]) => (
          <input
            key={name}
            type="hidden"
            name={name}
            value={Array.isArray(value) ? value[0] : value ?? ""}
          />
        ))}
        <button type="submit" className="bg-[var(--ink)] px-6 py-3 text-white">
          Try again
        </button>
      </form>
    </section>
  );
}

async function FlightsSearchLoader({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  await connection();
  const resolved = await searchParams;
  const cookieStore = await cookies();
  const parsed = parseFlightSearchRequest(
    resolved,
    cookieStore.get(LAST_FLIGHT_SEARCH_COOKIE)?.value
  );

  const searchKey = JSON.stringify(parsed);

  if (!parsed.hasActiveRouteSearch) {
    const [{ flights: upcomingFlights, unavailable }, airports] = await Promise.all([
      fetchUpcomingFlightsServer({
        origin: parsed.origin || undefined,
        destination: parsed.destination || undefined,
        limit: 12,
        passengers: parsed.passengers,
      }),
      fetchAirportsServer(),
    ]);

    if (unavailable) {
      return <UnavailableSearchState resolved={resolved} />;
    }

    return (
      <FlightsSearchClient
        key={searchKey}
        mode="explore"
        origin={parsed.origin}
        destination={parsed.destination}
        departureDate={parsed.departureDate}
        returnDate={parsed.returnDate}
        tripType={parsed.tripType}
        passengers={parsed.passengers}
        adults={parsed.adults}
        childrenCount={parsed.childrenCount}
        infants={parsed.infants}
        cabinClassParam={parsed.cabinClassParam}
        searchKey={searchKey}
        outboundFlights={[]}
        returnFlights={[]}
        upcomingFlights={upcomingFlights}
        airports={airports}
      />
    );
  }

  const [{ outboundFlights, returnFlights, unavailable }, airports, outboundWeather, returnWeather] =
    await Promise.all([
      fetchFlightsForSearch({
        origin: parsed.origin,
        destination: parsed.destination,
        departureDate: parsed.departureDate,
        returnDate: parsed.returnDate,
        tripType: parsed.tripType,
        passengers: parsed.passengers,
        adults: parsed.adults,
        children: parsed.childrenCount,
        infants: parsed.infants,
      }),
      fetchAirportsServer(),
      fetchRouteWeatherServer(parsed.origin, parsed.destination, parsed.departureDate),
      parsed.returnDate
        ? fetchRouteWeatherServer(parsed.destination, parsed.origin, parsed.returnDate)
        : Promise.resolve(null),
    ]);

  if (unavailable) {
    return <UnavailableSearchState resolved={resolved} />;
  }

  let alternateOutboundFlights: Flight[] = [];
  let alternateReturnFlights: Flight[] = [];

  if (
    outboundFlights.length === 0 ||
    (parsed.tripType === "round-trip" && returnFlights.length === 0)
  ) {
    const [altOut, altRet] = await Promise.all([
      outboundFlights.length === 0
        ? fetchUpcomingFlightsServer({
            origin: parsed.origin,
            destination: parsed.destination,
            limit: 8,
            passengers: parsed.passengers,
          })
        : Promise.resolve({ flights: [] as Flight[] }),
      parsed.tripType === "round-trip" && returnFlights.length === 0
        ? fetchUpcomingFlightsServer({
            origin: parsed.destination,
            destination: parsed.origin,
            limit: 8,
            passengers: parsed.passengers,
          })
        : Promise.resolve({ flights: [] as Flight[] }),
    ]);
    alternateOutboundFlights = altOut.flights;
    alternateReturnFlights = altRet.flights;
  }

  return (
    <FlightsSearchClient
      key={searchKey}
      mode="search"
      origin={parsed.origin}
      destination={parsed.destination}
      departureDate={parsed.departureDate}
      returnDate={parsed.returnDate}
      tripType={parsed.tripType}
      passengers={parsed.passengers}
      adults={parsed.adults}
      childrenCount={parsed.childrenCount}
      infants={parsed.infants}
      cabinClassParam={parsed.cabinClassParam}
      searchKey={searchKey}
      outboundFlights={outboundFlights}
      returnFlights={returnFlights}
      alternateOutboundFlights={alternateOutboundFlights}
      alternateReturnFlights={alternateReturnFlights}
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
