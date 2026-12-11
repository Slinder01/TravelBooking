"use client";

import { useState } from "react";
import Link from "next/link";
import { AirplaneIcon, ArrowUpRightIcon, BuildingsIcon } from "@/components/ui/icons";
import { itinerariesApi } from "@/lib/itineraries-api";
import { formatItineraryDate } from "@/lib/itinerary-format";
import { mapBackendFlight, type RawBackendFlight } from "@/lib/flights";
import { formatCurrency } from "@/lib/utils";
import type { ItineraryFlightSearch, ItineraryHotelSearch } from "@/types/itineraries";
import { btnOutline, Notice } from "./itinerary-ui";

type Loadable<T> = { status: "idle" | "loading" } | { status: "error"; error: string } | { status: "done"; data: T };

/** ITN-25 / ITN-26: reuse hotel and flight search with cities and dates taken from the itinerary. */
export function TravelSuggestions({ itineraryId, hasDays }: { itineraryId: string; hasDays: boolean }) {
  const [hotels, setHotels] = useState<Loadable<ItineraryHotelSearch>>({ status: "idle" });
  const [flights, setFlights] = useState<Loadable<ItineraryFlightSearch>>({ status: "idle" });

  const load = async <T,>(fn: () => Promise<T>, set: (v: Loadable<T>) => void) => {
    set({ status: "loading" });
    try {
      set({ status: "done", data: await fn() });
    } catch (err) {
      set({ status: "error", error: err instanceof Error ? err.message : "Search failed. Please try again." });
    }
  };

  return (
    <section className="border border-[var(--rule)] bg-white">
      <header className="border-b border-[var(--rule)] px-5 py-4">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">Stays & flights for this trip</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">Searched with the cities and dates of your days.</p>
      </header>

      <div className="space-y-5 px-5 py-4">
        {!hasDays && <p className="text-sm text-[var(--muted)]">Add days with cities to search stays and flights.</p>}

        {/* Hotels */}
        <div>
          <button type="button" disabled={!hasDays || hotels.status === "loading"} onClick={() => load(() => itinerariesApi.hotels(itineraryId), setHotels)} className={`${btnOutline} w-full`}>
            <BuildingsIcon className="h-4 w-4" />
            {hotels.status === "loading" ? "Searching stays…" : hotels.status === "done" ? "Refresh stays" : "Find stays"}
          </button>
          {hotels.status === "error" && <Notice tone="error" className="mt-3">{hotels.error}</Notice>}
          {hotels.status === "done" && (
            <ul className="mt-3 space-y-4">
              {hotels.data.stays.map(({ stay, hotels: list }) => (
                <li key={`${stay.city}-${stay.fromDay}`}>
                  <p className="text-sm font-semibold">
                    {stay.city}{" "}
                    <span className="font-normal text-[var(--muted)] tabular-nums">
                      · {formatItineraryDate(stay.checkIn, { year: undefined })} – {formatItineraryDate(stay.checkOut, { year: undefined })} · {stay.nights} {stay.nights === 1 ? "night" : "nights"}
                    </span>
                  </p>
                  {list.length === 0 ? (
                    <p className="mt-1 text-xs text-[var(--muted)]">No stays listed in {stay.city} yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
                      {list.slice(0, 4).map((h) => (
                        <li key={h._id} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <span className="min-w-0 truncate">{h.name}</span>
                          {typeof h.averageRating === "number" && h.averageRating > 0 && (
                            <span className="shrink-0 text-xs text-[var(--muted)] tabular-nums">{h.averageRating.toFixed(1)} / 5</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Flights */}
        <div>
          <button type="button" disabled={!hasDays || flights.status === "loading"} onClick={() => load(() => itinerariesApi.flights(itineraryId), setFlights)} className={`${btnOutline} w-full`}>
            <AirplaneIcon className="h-4 w-4" />
            {flights.status === "loading" ? "Searching flights…" : flights.status === "done" ? "Refresh flights" : "Find flights between cities"}
          </button>
          {flights.status === "error" && <Notice tone="error" className="mt-3">{flights.error}</Notice>}
          {flights.status === "done" && (
            <div className="mt-3 space-y-4">
              {flights.data.message && <p className="text-xs text-[var(--muted)]">{flights.data.message}</p>}
              {flights.data.legs.map((leg) => {
                const mapped = leg.flights.map((f) => mapBackendFlight(f as RawBackendFlight));
                const origin = leg.originAirports[0];
                const destination = leg.destinationAirports[0];
                const searchHref =
                  origin && destination
                    ? `/flights?${new URLSearchParams({ origin, destination, departureDate: leg.departureDate, tripType: "one-way", passengers: "1" })}`
                    : null;
                return (
                  <div key={leg.leg}>
                    <p className="text-sm font-semibold">
                      {leg.fromCity} → {leg.toCity}{" "}
                      <span className="font-normal text-[var(--muted)] tabular-nums">· {formatItineraryDate(leg.departureDate, { weekday: "short", year: undefined })}</span>
                    </p>
                    {leg.message && <p className="mt-1 text-xs text-[var(--muted)]">{leg.message}</p>}
                    {!leg.message && mapped.length === 0 && <p className="mt-1 text-xs text-[var(--muted)]">No scheduled flights on this date.</p>}
                    {mapped.length > 0 && (
                      <ul className="mt-2 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
                        {mapped.slice(0, 3).map((f) => (
                          <li key={f._id} className="flex items-center justify-between gap-3 py-2 text-sm tabular-nums">
                            <span className="min-w-0 truncate">
                              {f.departureTimeLocal} {f.departureAirportIata} → {f.arrivalTimeLocal} {f.arrivalAirportIata}
                              <span className="ml-1.5 text-xs text-[var(--muted)]">{f.flightNumber}</span>
                            </span>
                            {typeof f.cheapestPrice === "number" && <span className="shrink-0 font-semibold">{formatCurrency(f.cheapestPrice)}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {searchHref && (
                      <Link href={searchHref} className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold hover:underline underline-offset-4">
                        Open in flight search <ArrowUpRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
