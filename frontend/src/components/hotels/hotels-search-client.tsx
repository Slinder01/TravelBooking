"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HotelItem, HotelSearchParams, HotelSortBy } from "@/types/hotels";

interface HotelsSearchClientProps {
  initialHotels: HotelItem[];
  initialFilters: HotelSearchParams;
}

function getHotelPrice(hotel: HotelItem): number | undefined {
  return (
    hotel.startingPrice ??
    hotel.minPrice ??
    hotel.availableMatchingRooms?.[0]?.pricePerNight ??
    hotel.rooms?.[0]?.pricePerNight
  );
}

export function HotelsSearchClient({
  initialHotels,
  initialFilters,
}: HotelsSearchClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [destination, setDestination] = useState(
    initialFilters.destination ?? initialFilters.city ?? ""
  );
  const [checkIn, setCheckIn] = useState(initialFilters.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(initialFilters.checkOut ?? "");
  const [guests, setGuests] = useState(
    initialFilters.guests ? String(initialFilters.guests) : ""
  );
  const [rooms, setRooms] = useState(
    initialFilters.rooms ? String(initialFilters.rooms) : ""
  );
  const [minPrice, setMinPrice] = useState(
    initialFilters.minPrice !== undefined ? String(initialFilters.minPrice) : ""
  );
  const [maxPrice, setMaxPrice] = useState(
    initialFilters.maxPrice !== undefined ? String(initialFilters.maxPrice) : ""
  );
  const [minRating, setMinRating] = useState(
    initialFilters.minRating !== undefined ? String(initialFilters.minRating) : ""
  );
  const [sortBy, setSortBy] = useState<string>(
    initialFilters.sortBy ?? "rating_desc"
  );

  function applyQuery(overrides: Partial<Record<string, string>>) {
    const params = new URLSearchParams(searchParams.toString());

    const entries: Record<string, string> = {
      destination: destination.trim(),
      checkIn: checkIn.trim(),
      checkOut: checkOut.trim(),
      guests: guests.trim(),
      rooms: rooms.trim(),
      minPrice: minPrice.trim(),
      maxPrice: maxPrice.trim(),
      minRating: minRating.trim(),
      sortBy: sortBy.trim(),
      ...overrides,
    };

    for (const [key, value] of Object.entries(entries)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }

    const qs = params.toString();
    router.push(qs ? `/hotels?${qs}` : "/hotels");
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    applyQuery({});
  }

  function handleReset() {
    setDestination("");
    setCheckIn("");
    setCheckOut("");
    setGuests("");
    setRooms("");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("");
    setSortBy("rating_desc");
    router.push("/hotels");
  }

  const detailQuery = new URLSearchParams();
  if (checkIn.trim()) detailQuery.set("checkIn", checkIn.trim());
  if (checkOut.trim()) detailQuery.set("checkOut", checkOut.trim());
  const detailSuffix = detailQuery.toString() ? `?${detailQuery.toString()}` : "";

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-8">
      <header className="space-y-2 pb-6 border-b border-[var(--rule)]">
        <h1 className="text-3xl sm:text-4xl font-normal tracking-tight">
          Hotels Search &amp; Discovery
        </h1>
        <p className="text-sm text-[var(--muted)] tabular-nums">
          {initialHotels.length}{" "}
          {initialHotels.length === 1 ? "property" : "properties"} found
          {destination.trim() ? ` for "${destination.trim()}"` : ""}
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span>Destination or City</span>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Cairo, Dubai, Hotel name..."
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Check-in</span>
            <input
              type="date"
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Check-out</span>
            <input
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Guests</span>
            <input
              type="number"
              min={1}
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
              placeholder="2"
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Rooms</span>
            <input
              type="number"
              min={1}
              value={rooms}
              onChange={(e) => setRooms(e.target.value)}
              placeholder="1"
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[var(--rule)]">
          <label className="flex flex-col gap-1.5 text-sm">
            <span>Min Price / Night</span>
            <input
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="0"
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Max Price / Night</span>
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Any"
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Minimum Rating</span>
            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
            >
              <option value="">Any rating</option>
              <option value="3">3.0+ stars</option>
              <option value="4">4.0+ stars</option>
              <option value="4.5">4.5+ stars</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Sort By</span>
            <select
              value={sortBy}
              onChange={(e) => {
                const nextSort = e.target.value as HotelSortBy;
                setSortBy(nextSort);
                applyQuery({ sortBy: nextSort });
              }}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none"
            >
              <option value="rating_desc">Highest Rated</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="border border-[var(--rule)] px-6 py-2.5 text-sm rounded-full cursor-pointer"
          >
            Search Hotels
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="border border-[var(--rule)] px-5 py-2.5 text-sm rounded-full cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      </form>

      {initialHotels.length === 0 ? (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-8">
          <p className="text-base">
            No hotels match the current search or filter criteria.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {initialHotels.map((hotel) => {
            const price = getHotelPrice(hotel);
            return (
              <article
                key={hotel._id}
                className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <h2 className="text-xl font-normal">{hotel.name}</h2>
                  <p className="text-sm text-[var(--muted)]">
                    {[hotel.city, hotel.country].filter(Boolean).join(", ") ||
                      hotel.address ||
                      "Destination"}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums">
                    {typeof hotel.averageRating === "number" && (
                      <span>Rating: {hotel.averageRating.toFixed(1)} / 5</span>
                    )}
                    {typeof hotel.starRating === "number" && (
                      <span>{hotel.starRating}-Star</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-3">
                  <p className="text-lg tabular-nums">
                    {typeof price === "number" && Number.isFinite(price)
                      ? `$${price.toLocaleString()} / night`
                      : "Rate on selection"}
                  </p>
                  <Link
                    href={`/hotels/${hotel._id}${detailSuffix}`}
                    className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full inline-block"
                  >
                    View Rooms &amp; Details
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}