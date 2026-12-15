"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { HotelSelectDropdown } from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import {
  AirplaneIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BuildingsIcon,
  StarIcon,
} from "@/components/ui/icons";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import { mapBackendFlight, type RawBackendFlight } from "@/lib/flights";
import { resolveHotelImages } from "@/lib/hotel-media";
import { itinerariesApi } from "@/lib/itineraries-api";
import { formatItineraryDate } from "@/lib/itinerary-format";
import type {
  ItineraryDay,
  ItineraryFlightSearch,
  ItineraryHotelSearch,
} from "@/types/itineraries";
import { btnOutline, Notice } from "./itinerary-ui";

type Loadable<T> =
  | { status: "idle" | "loading" }
  | { status: "error"; error: string }
  | { status: "done"; data: T };

function getHotelMinRate(
  rooms?: { pricePerNight?: number }[]
): number | null {
  return (
    rooms?.reduce<number | null>(
      (min, rm) =>
        typeof rm.pricePerNight === "number"
          ? min === null
            ? rm.pricePerNight
            : Math.min(min, rm.pricePerNight)
          : min,
      null
    ) ?? null
  );
}

function HotelStayList({
  stays,
}: {
  stays: ItineraryHotelSearch["stays"];
}) {
  const { formatPrice } = useCurrency();
  return (
    <ul className="mt-4 space-y-4">
      {stays.map((entry) => {
        const { stay, hotels: list } = entry;
        const message =
          "message" in entry && typeof entry.message === "string" ? entry.message : undefined;
        const checkIn = stay.checkIn.slice(0, 10);
        const checkOut = stay.checkOut.slice(0, 10);
        return (
          <li key={`${stay.city}-${stay.fromDay}`}>
            <p className="text-sm font-semibold">
              {stay.city}{" "}
              <span className="font-normal text-[var(--muted)] tabular-nums">
                · {formatItineraryDate(stay.checkIn, { year: undefined })} –{" "}
                {formatItineraryDate(stay.checkOut, { year: undefined })} · {stay.nights}{" "}
                {stay.nights === 1 ? "night" : "nights"}
              </span>
            </p>
            {list.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--muted)]">
                {message ?? `No stays listed in ${stay.city} yet.`}
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {list.slice(0, 4).map((h) => {
                  const thumb = resolveHotelImages(h.images, stay.city)[0];
                  const minRate = getHotelMinRate(h.availableMatchingRooms);
                  const href = `/hotels/${h._id}?${new URLSearchParams({ checkIn, checkOut })}`;
                  return (
                    <li key={h._id}>
                      <Link
                        href={href}
                        className="group flex items-center gap-3 border border-[var(--rule)] hover:border-[var(--ink)] rounded-none rounded-br-[18px] p-2.5 transition-colors bg-white"
                      >
                        <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-none rounded-br-[12px] bg-[var(--panel-gray)]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumb}
                            alt={h.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[var(--ink)] truncate group-hover:underline underline-offset-4">
                            {h.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                            {typeof h.averageRating === "number" && h.averageRating > 0 && (
                              <span className="inline-flex items-center gap-1 text-[var(--ink)] font-medium">
                                <StarIcon className="h-3 w-3 text-[var(--terracotta)]" />
                                {h.averageRating.toFixed(1)}
                              </span>
                            )}
                            {minRate !== null && (
                              <span>From {formatPrice(minRate)} / night</span>
                            )}
                          </div>
                        </div>
                        <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FlightLegSuggestions({
  data,
}: {
  data: ItineraryFlightSearch;
}) {
  const { formatPrice } = useCurrency();
  return (
    <div className="mt-4 space-y-4">
      {data.message && <p className="text-xs text-[var(--muted)]">{data.message}</p>}
      {data.legs.map((leg) => {
        const mapped = leg.flights.map((f) => mapBackendFlight(f as RawBackendFlight));
        const legOrigin = leg.originAirports[0];
        const legDest = leg.destinationAirports[0];
        const searchHref =
          legOrigin && legDest
            ? `/flights?${new URLSearchParams({
                origin: legOrigin,
                destination: legDest,
                departureDate: leg.departureDate,
                tripType: "one-way",
                passengers: "1",
              })}`
            : null;
        return (
          <div key={leg.leg}>
            <p className="text-sm font-semibold inline-flex flex-wrap items-center gap-1.5">
              <span>{leg.fromCity}</span>
              <ArrowRightIcon className="h-3.5 w-3.5 text-[var(--muted)]" />
              <span>{leg.toCity}</span>
              <span className="font-normal text-[var(--muted)] tabular-nums">
                · {formatItineraryDate(leg.departureDate, { weekday: "short", year: undefined })}
              </span>
            </p>
            {leg.message && <p className="mt-1 text-xs text-[var(--muted)]">{leg.message}</p>}
            {!leg.message && mapped.length === 0 && (
              <p className="mt-1 text-xs text-[var(--muted)]">No scheduled flights on this date.</p>
            )}
            {mapped.length > 0 && (
              <ul className="mt-2.5 space-y-2">
                {mapped.slice(0, 3).map((f) => (
                  <li key={f._id}>
                    <Link
                      href={`/flights/${f._id}`}
                      className="group flex items-center justify-between gap-3 border border-[var(--rule)] hover:border-[var(--ink)] rounded-none rounded-br-[16px] px-3.5 py-2.5 text-sm tabular-nums transition-colors bg-white"
                    >
                      <div className="min-w-0">
                        <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                          <span>
                            {f.departureTimeLocal} {f.departureAirportIata}
                          </span>
                          <ArrowRightIcon className="h-3.5 w-3.5 text-[var(--muted)]" />
                          <span>
                            {f.arrivalTimeLocal} {f.arrivalAirportIata}
                          </span>
                        </p>
                        <p className="text-xs text-[var(--muted)] mt-0.5">{f.flightNumber}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {typeof f.cheapestPrice === "number" && (
                          <span className="font-bold text-[var(--ink)]">
                            {formatPrice(f.cheapestPrice)}
                          </span>
                        )}
                        <ArrowUpRightIcon className="h-4 w-4 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {searchHref && (
              <Link
                href={searchHref}
                className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-semibold hover:underline underline-offset-4"
              >
                Open in flight search <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}

function OriginFlightShortcut({
  destinationCity,
  destinationIata,
  days,
}: {
  destinationCity: string;
  destinationIata: string;
  days: ItineraryDay[];
}) {
  const [origin, setOrigin] = useState("");
  const [roundTrip, setRoundTrip] = useState(true);

  const originOptions = useMemo(
    () =>
      OFFICIAL_AIRPORTS.filter((a) => a.iataCode !== destinationIata).map((a) => ({
        value: a.iataCode,
        label: `${a.city} (${a.iataCode})`,
        sublabel: a.country,
      })),
    [destinationIata]
  );

  const params = new URLSearchParams({
    origin,
    destination: destinationIata,
    departureDate: days[0]?.date.slice(0, 10) ?? "",
    ...(roundTrip && days.length > 0 && { returnDate: days[days.length - 1].date.slice(0, 10) }),
    tripType: roundTrip ? "round-trip" : "one-way",
  });

  return (
    <div className="grid gap-3 border-t border-[var(--rule)] pt-4 text-sm">
      <div>
        <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
          Fly to {destinationCity} from
        </span>
        <HotelSelectDropdown
          ariaLabel={`Choose departure airport to ${destinationCity}`}
          value={origin}
          options={originOptions}
          placeholder="Choose an airport"
          onChange={setOrigin}
        />
      </div>
      <EditorialCheckbox checked={roundTrip} onChange={setRoundTrip}>
        <span className="text-sm text-[var(--ink)]">Return on the last day</span>
      </EditorialCheckbox>
      {origin && (
        <Link className={btnOutline} href={`/flights?${params}`}>
          <AirplaneIcon className="h-4 w-4" /> Find flights
          <ArrowUpRightIcon className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function buttonLabel(status: Loadable<unknown>["status"], idle: string, loading: string, refresh: string) {
  if (status === "loading") return loading;
  if (status === "done") return refresh;
  return idle;
}

/** Live stays and flight suggestions matched to the cities and dates in the itinerary. */
export function TravelSuggestions({ itineraryId, days }: { itineraryId: string; days: ItineraryDay[] }) {
  const [hotels, setHotels] = useState<Loadable<ItineraryHotelSearch>>({ status: "idle" });
  const [flights, setFlights] = useState<Loadable<ItineraryFlightSearch>>({ status: "idle" });
  const hasDays = days.length > 0;
  const city = days[0]?.city?.toLowerCase().replaceAll("_", " ");
  const destination = OFFICIAL_AIRPORTS.find((a) => a.city.toLowerCase() === city);

  const load = async <T,>(fn: () => Promise<T>, set: (v: Loadable<T>) => void) => {
    set({ status: "loading" });
    try {
      set({ status: "done", data: await fn() });
    } catch (err) {
      set({ status: "error", error: err instanceof Error ? err.message : "Search failed. Please try again." });
    }
  };

  return (
    <section className="border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white">
      <header className="border-b border-[var(--rule)] px-5 py-4">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">Stays & flights for this trip</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">Searched with the cities and dates of your days.</p>
      </header>

      <div className="space-y-5 px-5 py-4">
        {!hasDays && (
          <p className="text-sm text-[var(--muted)]">Add days with cities to search stays and flights.</p>
        )}

        <div>
          <button
            type="button"
            disabled={!hasDays || hotels.status === "loading"}
            onClick={() => load(() => itinerariesApi.hotels(itineraryId), setHotels)}
            className={`${btnOutline} w-full`}
          >
            <BuildingsIcon className="h-4 w-4" />
            {buttonLabel(hotels.status, "Find stays", "Searching stays…", "Refresh stays")}
          </button>
          {hotels.status === "error" && <Notice tone="error" className="mt-3">{hotels.error}</Notice>}
          {hotels.status === "done" && <HotelStayList stays={hotels.data.stays} />}
        </div>

        {destination ? (
          <OriginFlightShortcut
            destinationCity={destination.city}
            destinationIata={destination.iataCode}
            days={days}
          />
        ) : (
          hasDays && <p className="text-xs text-[var(--muted)]">No airport is listed for {days[0].city}.</p>
        )}

        <div className="border-t border-[var(--rule)] pt-4">
          <button
            type="button"
            disabled={!hasDays || flights.status === "loading"}
            onClick={() => load(() => itinerariesApi.flights(itineraryId), setFlights)}
            className={`${btnOutline} w-full`}
          >
            <AirplaneIcon className="h-4 w-4" />
            {buttonLabel(flights.status, "Find flights between cities", "Searching flights…", "Refresh flights")}
          </button>
          {flights.status === "error" && <Notice tone="error" className="mt-3">{flights.error}</Notice>}
          {flights.status === "done" && <FlightLegSuggestions data={flights.data} />}
        </div>
      </div>
    </section>
  );
}
