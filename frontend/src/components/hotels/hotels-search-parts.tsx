"use client";

import { FormEvent, RefObject, ViewTransition } from "react";
import Link from "next/link";
import { AnimatePresence } from "motion/react";
import { EditorialNumberInput } from "@/components/ui/editorial-number-input";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  BuildingsIcon,
  CaretDownIcon,
  FilterIcon,
  GalleryIcon,
  HotelAmenityIcon,
  MapPinIcon,
  RestartIcon,
  StarIcon,
  UsersIcon,
} from "@/components/ui/icons";

export function HotelsResultsHeader({
  destination,
  count,
  hasActiveFilters,
  onReset,
}: {
  destination: string;
  count: number;
  hasActiveFilters: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors mb-4 group"
        >
          <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Back to Explore</span>
        </Link>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)]">
          {destination.trim() ? `Stays in ${destination.trim()}` : "Discover Hotels"}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-2 tabular-nums">
          {count} {count === 1 ? "property" : "properties"} available
        </p>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer self-start sm:self-end"
        >
          <RestartIcon className="w-3.5 h-3.5" />
          <span>Reset Filters</span>
        </button>
      )}
    </div>
  );
}
import {
  HotelDateRangePopover,
  HotelDestinationPopover,
  HotelGuestsPopover,
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { resolveHotelImages } from "@/lib/hotel-media";
import { HotelItem, HotelSortBy } from "@/types/hotels";
import { SlidingTabIndicator, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { cn } from "@/lib/utils";

export type ActivePopover = "destination" | "dates" | "guests" | null;

const RATING_OPTIONS: VoyaSelectOption[] = [
  { value: "", label: "Any rating", sublabel: "All guest scores" },
  { value: "3", label: "3.0+ stars", sublabel: "Good & above" },
  { value: "4", label: "4.0+ stars", sublabel: "Very good & above" },
  { value: "4.5", label: "4.5+ stars", sublabel: "Exceptional stays" },
];

const SORT_TABS: { id: HotelSortBy; label: string; subtitle: string }[] = [
  { id: "rating_desc", label: "Highest Rated", subtitle: "Top guest scores" },
  { id: "price_asc", label: "Lowest Price", subtitle: "Best nightly rate" },
  { id: "price_desc", label: "Luxury First", subtitle: "Highest nightly rate" },
];

function getHotelPrice(hotel: HotelItem): number | undefined {
  return (
    hotel.pricePerNight ??
    hotel.startingPrice ??
    hotel.minPrice ??
    hotel.availableMatchingRooms?.[0]?.pricePerNight ??
    hotel.rooms?.[0]?.pricePerNight
  );
}

export function HotelsSearchBar({
  searchBarRef,
  activePopover,
  setActivePopover,
  destination,
  setDestination,
  checkIn,
  setCheckIn,
  checkOut,
  setCheckOut,
  guests,
  setGuests,
  rooms,
  setRooms,
  checkInFmt,
  checkOutFmt,
  stayNights,
  isPending = false,
  onSubmit,
}: {
  searchBarRef: RefObject<HTMLFormElement | null>;
  activePopover: ActivePopover;
  setActivePopover: (p: ActivePopover) => void;
  destination: string;
  setDestination: (v: string) => void;
  checkIn: string;
  setCheckIn: (v: string) => void;
  checkOut: string;
  setCheckOut: (v: string) => void;
  guests: number;
  setGuests: (v: number) => void;
  rooms: number;
  setRooms: (v: number) => void;
  checkInFmt: { primary: string; year: string };
  checkOutFmt: { primary: string; year: string };
  stayNights: number;
  isPending?: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section className="w-full border-b border-[var(--rule)] bg-[var(--panel-gray)]/40">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-6 sm:py-8">
        <form
          ref={searchBarRef}
          onSubmit={onSubmit}
          className="w-full bg-white text-[var(--ink)] rounded-none rounded-br-[35px] border border-[var(--rule)] shadow-[0_12px_36px_rgba(32,33,33,0.06)] relative z-20"
        >
          <div className="flex items-center justify-between px-4 sm:px-6 md:px-8 pt-4 pb-3 border-b border-[var(--rule)] gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
              <BuildingsIcon className="w-4 h-4 text-[var(--ink)]" />
              <span>Stays &amp; Properties</span>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setActivePopover(activePopover === "guests" ? null : "guests")
                }
                aria-expanded={activePopover === "guests"}
                className={cn(
                  "flex items-center gap-2 h-9 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  activePopover === "guests"
                    ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                    : "bg-[var(--panel-gray)]/60 border-[var(--rule)] text-[var(--ink)] hover:border-[var(--ink)]"
                )}
              >
                <UsersIcon className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {guests} {guests === 1 ? "Guest" : "Guests"} · {rooms}{" "}
                  {rooms === 1 ? "Room" : "Rooms"}
                </span>
                <CaretDownIcon
                  className={cn(
                    "w-3.5 h-3.5 transition-transform duration-200",
                    activePopover === "guests" && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence>
                {activePopover === "guests" && (
                  <HotelGuestsPopover
                    guests={guests}
                    rooms={rooms}
                    onChangeGuests={setGuests}
                    onChangeRooms={setRooms}
                    onClose={() => setActivePopover(null)}
                  />
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch divide-y md:divide-y-0 md:divide-x divide-[var(--rule)] px-4 sm:px-6 md:px-8 py-4 md:py-5">
            <div className="md:col-span-5 md:pr-5 pb-4 md:pb-0 relative">
              <button
                type="button"
                onClick={() =>
                  setActivePopover(
                    activePopover === "destination" ? null : "destination"
                  )
                }
                className="w-full text-left group cursor-pointer focus:outline-none"
              >
                <span className="text-xs font-medium text-[var(--muted)] block">
                  Destination or Property
                </span>
                <div className="text-2xl font-bold tracking-tight text-[var(--ink)] mt-1 truncate">
                  {destination.trim() || "Anywhere"}
                </div>
                <div className="text-xs text-[var(--muted)] mt-0.5 truncate">
                  {destination.trim()
                    ? "Click to change city or hotel"
                    : "Cairo, Luxor, Dubai, London..."}
                </div>
              </button>

              <AnimatePresence>
                {activePopover === "destination" && (
                  <HotelDestinationPopover
                    value={destination}
                    onSelect={(next) => setDestination(next)}
                    onClose={() => setActivePopover(null)}
                  />
                )}
              </AnimatePresence>
            </div>

            <div className="md:col-span-2 md:px-5 py-4 md:py-0 relative">
              <button
                type="button"
                onClick={() =>
                  setActivePopover(activePopover === "dates" ? null : "dates")
                }
                className="w-full text-left cursor-pointer focus:outline-none"
              >
                <span className="text-xs font-medium text-[var(--muted)] block">
                  Check-in
                </span>
                <div className="text-lg font-bold text-[var(--ink)] mt-1 tabular-nums truncate">
                  {checkInFmt.primary}
                </div>
                <div className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                  {checkInFmt.year}
                </div>
              </button>

              <AnimatePresence>
                {activePopover === "dates" && (
                  <HotelDateRangePopover
                    checkIn={checkIn}
                    checkOut={checkOut}
                    onSelectCheckIn={setCheckIn}
                    onSelectCheckOut={setCheckOut}
                    onClose={() => setActivePopover(null)}
                  />
                )}
              </AnimatePresence>
            </div>

            <div className="md:col-span-2 md:px-5 py-4 md:py-0">
              <button
                type="button"
                onClick={() =>
                  setActivePopover(activePopover === "dates" ? null : "dates")
                }
                className="w-full text-left cursor-pointer focus:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--muted)]">
                    Check-out
                  </span>
                  {stayNights > 0 && (
                    <span className="text-[11px] font-semibold text-[var(--terracotta)] tabular-nums">
                      {stayNights}n
                    </span>
                  )}
                </div>
                <div className="text-lg font-bold text-[var(--ink)] mt-1 tabular-nums truncate">
                  {checkOutFmt.primary}
                </div>
                <div className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                  {checkOutFmt.year}
                </div>
              </button>
            </div>

            <div className="md:col-span-3 pt-4 md:pt-0 md:pl-5 flex items-center justify-center">
              <button
                type="submit"
                disabled={isPending}
                className={cn(
                  "w-full h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold text-[15px] px-6 flex items-center justify-center gap-2 cursor-pointer group whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2 disabled:opacity-60",
                  TACTILE_BUTTON
                )}
              >
                {isPending && <RestartIcon className="w-4 h-4 animate-spin" />}
                <span>{isPending ? "Searching…" : "Search Hotels"}</span>
                {!isPending && (
                  <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

export function HotelFiltersSidebar({
  currency,
  minPrice,
  maxPrice,
  minRating,
  hasActiveFilters,
  isPending = false,
  onMinPriceChange,
  onMaxPriceChange,
  onMinRatingChange,
  onApply,
  onReset,
}: {
  currency: string;
  minPrice: string;
  maxPrice: string;
  minRating: string;
  hasActiveFilters: boolean;
  isPending?: boolean;
  onMinPriceChange: (v: string) => void;
  onMaxPriceChange: (v: string) => void;
  onMinRatingChange: (v: string) => void;
  onApply: () => void;
  onReset: () => void;
}) {
  return (
    <aside className="lg:col-span-3 border border-[var(--rule)] bg-white p-6 rounded-none rounded-br-[25px] space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-[var(--rule)]">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-none bg-[var(--ink)] text-white flex items-center justify-center">
            <FilterIcon className="w-4 h-4" />
          </span>
          <h2 className="text-base font-bold text-[var(--ink)]">Refine stays</h2>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] underline underline-offset-4 cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          Nightly Price ({currency})
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="hotel-filter-min-price" className="block text-xs text-[var(--muted)]">
              Min
            </label>
            <EditorialNumberInput
              id="hotel-filter-min-price"
              controls="none"
              prefix={currency}
              allowDecimal
              min={0}
              step={50}
              shiftStep={250}
              value={minPrice}
              onChange={onMinPriceChange}
              placeholder="0"
              ariaLabel={`Minimum nightly price in ${currency}`}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="hotel-filter-max-price" className="block text-xs text-[var(--muted)]">
              Max
            </label>
            <EditorialNumberInput
              id="hotel-filter-max-price"
              controls="none"
              prefix={currency}
              allowDecimal
              min={0}
              step={50}
              shiftStep={250}
              value={maxPrice}
              onChange={onMaxPriceChange}
              placeholder="Any"
              ariaLabel={`Maximum nightly price in ${currency}`}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2.5 pt-4 border-t border-[var(--rule)]">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          Minimum Rating
        </p>
        <HotelSelectDropdown
          value={minRating}
          options={RATING_OPTIONS}
          ariaLabel="Minimum hotel rating"
          onChange={onMinRatingChange}
        />
      </div>

      <button
        type="button"
        disabled={isPending}
        onClick={onApply}
        className={cn(
          "w-full h-11 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60",
          TACTILE_BUTTON
        )}
      >
        {isPending && <RestartIcon className="w-4 h-4 animate-spin" />}
        <span>{isPending ? "Updating…" : "Apply Filters"}</span>
      </button>
    </aside>
  );
}

export function HotelResultsColumn({
  hotels,
  sortBy,
  hasActiveFilters,
  isPending = false,
  detailSuffix,
  onSortChange,
  onReset,
}: {
  hotels: HotelItem[];
  sortBy: HotelSortBy;
  hasActiveFilters: boolean;
  isPending?: boolean;
  detailSuffix: string;
  onSortChange: (sort: HotelSortBy) => void;
  onReset: () => void;
}) {
  return (
    <div
      className={cn(
        "lg:col-span-9 space-y-6 transition-opacity duration-200",
        isPending && "opacity-60"
      )}
    >
      <div
        role="tablist"
        aria-label="Sort hotels"
        className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--rule)] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[var(--rule)]"
      >
        {SORT_TABS.map((tab) => {
          const active = sortBy === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSortChange(tab.id)}
              className={cn(
                "px-5 py-4 text-left cursor-pointer relative",
                TACTILE_BUTTON,
                active
                  ? "bg-[var(--panel-gray)]/60 text-[var(--ink)]"
                  : "bg-white text-[var(--muted)] hover:bg-[var(--panel-gray)]/30 hover:text-[var(--ink)]"
              )}
            >
              {active && (
                <SlidingTabIndicator
                  layoutId="hotel-sort-underline"
                  className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[var(--ink)]"
                />
              )}
              <div className="text-sm font-bold text-[var(--ink)]">{tab.label}</div>
              <div className="text-xs text-[var(--muted)] mt-0.5">{tab.subtitle}</div>
            </button>
          );
        })}
      </div>

      {hotels.length === 0 ? (
        <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] mx-auto flex items-center justify-center text-[var(--ink)]">
            <BuildingsIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-xl font-bold text-[var(--ink)]">
              No properties match your criteria
            </h3>
            <p className="text-sm text-[var(--muted)]">
              Adjust your destination, dates, or price filters to explore available stays.
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <RestartIcon className="w-4 h-4" />
              <span>Reset all filters</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {hotels.map((hotel) => (
            <HotelResultCard
              key={hotel._id}
              hotel={hotel}
              detailSuffix={detailSuffix}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function HotelResultCard({
  hotel,
  detailSuffix,
}: {
  hotel: HotelItem;
  detailSuffix: string;
}) {
  const { formatPrice } = useCurrency();
  const price = getHotelPrice(hotel);
  const photos = resolveHotelImages(hotel.images, hotel.city);
  const amenities = (hotel.amenities ?? []).slice(0, 4);

  return (
    <article className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white rounded-none rounded-br-[28px] overflow-hidden transition-colors grid grid-cols-1 md:grid-cols-12 group">
      <ViewTransition name={`hotel-hero-${hotel._id}`} share="vt-morph" default="none">
        <Link
          href={`/hotels/${hotel._id}${detailSuffix}`}
          transitionTypes={["nav-forward"]}
          className="md:col-span-4 relative h-56 md:h-auto min-h-[210px] overflow-hidden bg-[var(--panel-gray)] block"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photos[0]}
            alt={hotel.name}
            loading="lazy"
            className="w-full h-full md:absolute md:inset-0 object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          {photos.length > 1 && (
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-sm text-white text-[11px] font-semibold tabular-nums">
              <GalleryIcon className="w-3.5 h-3.5" />
              <span>{photos.length} photos</span>
            </span>
          )}
        </Link>
      </ViewTransition>

      <div className="md:col-span-8 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        <div className="space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/hotels/${hotel._id}${detailSuffix}`}
              transitionTypes={["nav-forward"]}
              className="text-2xl font-bold tracking-tight text-[var(--ink)] hover:underline underline-offset-4"
            >
              {hotel.name}
            </Link>
            {typeof hotel.starRating === "number" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] tabular-nums">
                <StarIcon className="w-3 h-3 text-[var(--terracotta)]" />
                <span>{hotel.starRating}-Star</span>
              </span>
            )}
          </div>

          <p className="text-sm text-[var(--muted)] flex items-center gap-1.5">
            <MapPinIcon className="w-4 h-4 text-[var(--muted)] shrink-0" />
            <span className="truncate">
              {[hotel.city, hotel.country].filter(Boolean).join(", ") ||
                hotel.address ||
                "Destination"}
            </span>
          </p>

          {typeof hotel.averageRating === "number" &&
            hotel.averageRating > 0 &&
            (hotel.reviewCount ?? 0) > 0 && (
              <div className="flex items-center gap-2 text-sm tabular-nums">
                <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)]">
                  <StarIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
                  {hotel.averageRating.toFixed(1)} / 5
                </span>
                {typeof hotel.reviewCount === "number" && (
                  <span className="text-[var(--muted)]">
                    ({hotel.reviewCount} {hotel.reviewCount === 1 ? "review" : "reviews"})
                  </span>
                )}
              </div>
            )}

          {amenities.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {amenities.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[var(--rule)] bg-[var(--panel-gray)]/50 text-[11px] font-medium text-[var(--ink)]/85"
                >
                  <HotelAmenityIcon amenity={item} className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 pt-4 sm:pt-0 border-t sm:border-t-0 border-[var(--rule)] shrink-0">
          <div className="sm:text-right tabular-nums">
            {typeof price === "number" && Number.isFinite(price) ? (
              <>
                <div className="text-2xl font-bold text-[var(--ink)]">
                  {formatPrice(price)}
                </div>
                <div className="text-xs text-[var(--muted)]">per night</div>
              </>
            ) : (
              <div className="text-sm font-semibold text-[var(--muted)]">
                Rate on selection
              </div>
            )}
          </div>

          <Link
            href={`/hotels/${hotel._id}${detailSuffix}`}
            transitionTypes={["nav-forward"]}
            className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold transition-[transform,background-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] group/btn whitespace-nowrap"
          >
            <span>View Rooms</span>
            <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
