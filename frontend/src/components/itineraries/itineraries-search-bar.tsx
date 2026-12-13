"use client";

import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRightIcon, MapPinIcon, RestartIcon, SearchIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { HotelSelectDropdown, type VoyaSelectOption } from "@/components/hotels/hotel-search-popovers";

const SORT_OPTIONS: VoyaSelectOption[] = [
  { value: "newest", label: "Newest first", sublabel: "Recently shared trips" },
  { value: "oldest", label: "Oldest first", sublabel: "Earliest shared trips" },
];

interface ItinerariesSearchBarProps {
  initialCity?: string; initialMinDays?: string; initialMaxDays?: string;
  initialQuery?: string;
  initialCountry?: string;
  initialSort?: "newest" | "oldest";
}

export function ItinerariesSearchBar({
  initialCity = "", initialMinDays = "", initialMaxDays = "",
  initialQuery = "",
  initialCountry = "",
  initialSort = "newest",
}: ItinerariesSearchBarProps) {
  const [city, setCity] = useState(initialCity);
  const [minDays, setMinDays] = useState(initialMinDays);
  const [maxDays, setMaxDays] = useState(initialMaxDays);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [q, setQ] = useState(initialQuery);
  const [country, setCountry] = useState(initialCountry);
  const [sort, setSort] = useState<"newest" | "oldest">(initialSort);

  function pushQuery(overrides?: { q?: string; country?: string; sort?: "newest" | "oldest" }) {
    const nextQ = (overrides?.q ?? q).trim();
    const nextCountry = (overrides?.country ?? country).trim();
    const nextSort = overrides?.sort ?? sort;

    const params = new URLSearchParams();
    if (city.trim()) params.set("city", city.trim());
    if (minDays) params.set("minDays", minDays);
    if (maxDays) params.set("maxDays", maxDays);
    if (nextQ) params.set("q", nextQ);
    if (nextCountry) params.set("country", nextCountry);
    if (nextSort && nextSort !== "newest") params.set("sort", nextSort);
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/itineraries?${qs}` : "/itineraries");
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    pushQuery();
  }

  function handleReset() {
    setCity(""); setMinDays(""); setMaxDays("");
    setQ("");
    setCountry("");
    setSort("newest");
    startTransition(() => {
      router.push("/itineraries");
    });
  }

  const hasFilters = Boolean(city || minDays || maxDays || q.trim() || country.trim() || sort !== "newest");

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-10 bg-white border border-[var(--rule)] rounded-none rounded-br-[28px] p-4 sm:p-5 shadow-[0_12px_36px_rgba(32,33,33,0.05)] grid gap-3 md:grid-cols-[2fr_1.1fr_190px_auto] items-center"
    >
      <label className="relative block">
        <span className="sr-only">Search itineraries</span>
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by title or keyword..."
          className="w-full h-11 pl-11 pr-4 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none"
        />
      </label>

      <label className="relative block">
        <span className="sr-only">Country</span>
        <MapPinIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
        <input
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          placeholder="Country (e.g. Egypt)"
          className="w-full h-11 pl-11 pr-4 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none"
        />
      </label>

      <HotelSelectDropdown
        value={sort}
        options={SORT_OPTIONS}
        ariaLabel="Sort itineraries"
        onChange={(next) => {
          const safe = next === "oldest" ? "oldest" : "newest";
          setSort(safe);
          pushQuery({ sort: safe });
        }}
      />

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isPending}
          className={`flex-1 md:flex-none h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer group whitespace-nowrap disabled:opacity-60 ${TACTILE_BUTTON}`}
        >
          {isPending && <RestartIcon className="w-4 h-4 animate-spin" />}
          <span>{isPending ? "Searching…" : "Search"}</span>
          {!isPending && (
            <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          )}
        </button>
        {hasFilters && (
          <button
            type="button"
            disabled={isPending}
            onClick={handleReset}
            aria-label="Reset filters"
            className={`h-11 w-11 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] inline-flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50 ${TACTILE_BUTTON}`}
          >
            <RestartIcon className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="grid gap-3 pt-3 border-t border-[var(--rule)] sm:grid-cols-3 md:col-span-full">
        <input
          className="h-11 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white px-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none transition-colors"
          aria-label="City"
          placeholder="City (e.g. Luxor)"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <input
          className="h-11 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white px-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none tabular-nums transition-colors"
          type="number"
          min={1}
          max={maxDays || 60}
          placeholder="Min days"
          aria-label="Minimum days"
          value={minDays}
          onChange={(e) => setMinDays(e.target.value)}
        />
        <input
          className="h-11 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white px-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none tabular-nums transition-colors"
          type="number"
          min={minDays || 1}
          max={60}
          placeholder="Max days"
          aria-label="Maximum days"
          value={maxDays}
          onChange={(e) => setMaxDays(e.target.value)}
        />
      </div>
    </form>
  );
}
