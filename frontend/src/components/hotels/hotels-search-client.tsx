"use client";

import { FormEvent, useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import {
  HotelFiltersSidebar,
  HotelResultsColumn,
  HotelsResultsHeader,
  HotelsSearchBar,
  type ActivePopover,
} from "@/components/hotels/hotels-search-parts";
import { useCurrency } from "@/components/providers/currency-provider";
import { HotelItem, HotelSearchParams, HotelSortBy } from "@/types/hotels";

interface HotelsSearchClientProps {
  initialHotels: HotelItem[];
  initialFilters: HotelSearchParams;
}

function formatDisplayDate(dateStr?: string): { primary: string; year: string } {
  if (!dateStr) return { primary: "Any date", year: "Add dates" };
  try {
    const parsed = parseISO(dateStr);
    if (Number.isNaN(parsed.getTime())) return { primary: "Any date", year: "Add dates" };
    return { primary: format(parsed, "EEE, d MMM"), year: format(parsed, "yyyy") };
  } catch {
    return { primary: "Any date", year: "Add dates" };
  }
}

function buildDetailSuffix(checkIn: string, checkOut: string): string {
  const detailQuery = new URLSearchParams();
  if (checkIn.trim()) detailQuery.set("checkIn", checkIn.trim());
  if (checkOut.trim()) detailQuery.set("checkOut", checkOut.trim());
  const qs = detailQuery.toString();
  return qs ? `?${qs}` : "";
}

function getStayNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0;
  return Math.max(0, differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn)));
}

function hasAnyFilter(fields: string[]): boolean {
  return fields.some((v) => Boolean(v.trim()));
}

function getInitialSearchState(initialFilters: HotelSearchParams) {
  return {
    destination: initialFilters.destination ?? initialFilters.city ?? "",
    checkIn: initialFilters.checkIn ?? "",
    checkOut: initialFilters.checkOut ?? "",
    guests: initialFilters.guests ?? 2,
    rooms: initialFilters.rooms ?? 1,
    minRating: initialFilters.minRating !== undefined ? String(initialFilters.minRating) : "",
    sortBy: (initialFilters.sortBy as HotelSortBy) ?? "rating_desc",
  };
}

function egpToDisplayInput(
  egp: number | undefined,
  currency: string,
  rate: number
): string {
  if (egp === undefined || !Number.isFinite(egp)) return "";
  if (currency === "EGP" || !rate || rate <= 0) return String(Math.round(egp));
  return String(Math.round(egp * rate * 100) / 100);
}

function displayInputToEgpString(
  raw: string,
  currency: string,
  rate: number
): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const val = Number(trimmed);
  if (!Number.isFinite(val) || val < 0) return "";
  if (currency === "EGP" || !rate || rate <= 0) return String(Math.round(val));
  return String(Math.round(val / rate));
}

export function HotelsSearchClient({
  initialHotels,
  initialFilters,
}: HotelsSearchClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currency, rates } = useCurrency();
  const activeRate = rates[currency] ?? 1;
  const init = getInitialSearchState(initialFilters);

  const [destination, setDestination] = useState(init.destination);
  const [checkIn, setCheckIn] = useState(init.checkIn);
  const [checkOut, setCheckOut] = useState(init.checkOut);
  const [guests, setGuests] = useState<number>(init.guests);
  const [rooms, setRooms] = useState<number>(init.rooms);
  const [priceDraft, setPriceDraft] = useState<{
    currency: string;
    min?: string;
    max?: string;
  }>({ currency });
  const [minRating, setMinRating] = useState(init.minRating);
  const [sortBy, setSortBy] = useState<HotelSortBy>(init.sortBy);
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [isPending, startTransition] = useTransition();
  const searchBarRef = useRef<HTMLFormElement>(null);

  const minPrice =
    priceDraft.currency === currency && priceDraft.min !== undefined
      ? priceDraft.min
      : egpToDisplayInput(initialFilters.minPrice, currency, activeRate);
  const maxPrice =
    priceDraft.currency === currency && priceDraft.max !== undefined
      ? priceDraft.max
      : egpToDisplayInput(initialFilters.maxPrice, currency, activeRate);

  useEffect(() => {
    if (!activePopover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-search-portal='true']")) return;
      if (searchBarRef.current && !searchBarRef.current.contains(target as Node)) {
        setActivePopover(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [activePopover]);

  function applyQuery(overrides: Partial<Record<string, string>>) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmedCheckIn = (overrides.checkIn ?? checkIn).trim();
    const trimmedCheckOut = (overrides.checkOut ?? checkOut).trim();
    const hasValidDatePair =
      Boolean(trimmedCheckIn && trimmedCheckOut) &&
      getStayNights(trimmedCheckIn, trimmedCheckOut) >= 1;

    const minPriceEgp =
      overrides.minPrice !== undefined
        ? overrides.minPrice
        : displayInputToEgpString(minPrice, currency, activeRate);
    const maxPriceEgp =
      overrides.maxPrice !== undefined
        ? overrides.maxPrice
        : displayInputToEgpString(maxPrice, currency, activeRate);

    const entries: Record<string, string> = {
      destination: destination.trim(),
      guests: String(guests),
      rooms: String(rooms),
      minPrice: minPriceEgp,
      maxPrice: maxPriceEgp,
      minRating: minRating.trim(),
      sortBy,
      ...overrides,
      checkIn: hasValidDatePair ? trimmedCheckIn : "",
      checkOut: hasValidDatePair ? trimmedCheckOut : "",
    };

    // Always drop legacy `city` alias once user submits/clears `destination`
    params.delete("city");
    for (const [key, value] of Object.entries(entries)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/hotels?${qs}` : "/hotels");
    });
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setActivePopover(null);
    applyQuery({});
  }

  function handleReset() {
    setDestination("");
    setCheckIn("");
    setCheckOut("");
    setGuests(2);
    setRooms(1);
    setPriceDraft({ currency });
    setMinRating("");
    setSortBy("rating_desc");
    setActivePopover(null);
    startTransition(() => {
      router.push("/hotels");
    });
  }

  const hasActiveFilters = hasAnyFilter([
    destination,
    checkIn,
    checkOut,
    minPrice,
    maxPrice,
    minRating,
  ]);

  return (
    <div className="flex-1 bg-white">
      <HotelsSearchBar
        searchBarRef={searchBarRef}
        activePopover={activePopover}
        setActivePopover={setActivePopover}
        destination={destination}
        setDestination={setDestination}
        checkIn={checkIn}
        setCheckIn={setCheckIn}
        checkOut={checkOut}
        setCheckOut={setCheckOut}
        guests={guests}
        setGuests={setGuests}
        rooms={rooms}
        setRooms={setRooms}
        checkInFmt={formatDisplayDate(checkIn)}
        checkOutFmt={formatDisplayDate(checkOut)}
        stayNights={getStayNights(checkIn, checkOut)}
        isPending={isPending}
        onSubmit={handleSubmit}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 space-y-8">
        <HotelsResultsHeader
          destination={destination}
          count={initialHotels.length}
          hasActiveFilters={hasActiveFilters}
          onReset={handleReset}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <HotelFiltersSidebar
            currency={currency}
            minPrice={minPrice}
            maxPrice={maxPrice}
            minRating={minRating}
            hasActiveFilters={hasActiveFilters}
            isPending={isPending}
            onMinPriceChange={(val) =>
              setPriceDraft((prev) => ({
                ...(prev.currency === currency ? prev : {}),
                currency,
                min: val,
              }))
            }
            onMaxPriceChange={(val) =>
              setPriceDraft((prev) => ({
                ...(prev.currency === currency ? prev : {}),
                currency,
                max: val,
              }))
            }
            onMinRatingChange={(next) => {
              setMinRating(next);
              applyQuery({ minRating: next });
            }}
            onApply={() => applyQuery({})}
            onReset={handleReset}
          />

          <HotelResultsColumn
            hotels={initialHotels}
            sortBy={sortBy}
            hasActiveFilters={hasActiveFilters}
            isPending={isPending}
            detailSuffix={buildDetailSuffix(checkIn, checkOut)}
            onSortChange={(next) => {
              setSortBy(next);
              applyQuery({ sortBy: next });
            }}
            onReset={handleReset}
          />
        </div>
      </section>
    </div>
  );
}
