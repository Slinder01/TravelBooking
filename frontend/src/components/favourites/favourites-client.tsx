"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import {
  ArrowUpRightIcon,
  BookmarkIcon,
  BookmarkOutlineIcon,
  BuildingsIcon,
  CalendarIcon,
  CompassIcon,
  MapPinIcon,
  RestartIcon,
  StarIcon,
} from "@/components/ui/icons";
import {
  SlidingTabIndicator,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  fetchFavourites,
  removeFavourite,
  type FavouriteEntry,
  type FavouriteFilterType,
  type FavouriteHotelEntry,
  type FavouriteItineraryEntry,
  type PaginatedFavouritesResponse,
} from "@/lib/favourites-api";
import { resolveCityFallbackImage, resolveHotelImages } from "@/lib/hotel-media";
import { cityGroups, formatItineraryDate, tripLength } from "@/lib/itinerary-format";
import { cn } from "@/lib/utils";
import type { ItineraryDay, ItinerarySummaryItem } from "@/types/itineraries";

const PAGE_SIZE = 10;

const EMPTY_PAGE: PaginatedFavouritesResponse = {
  items: [],
  total: 0,
  page: 1,
  limit: PAGE_SIZE,
  totalPages: 0,
};

const TABS: Array<{ key: FavouriteFilterType; label: string }> = [
  { key: "all", label: "All" },
  { key: "hotel", label: "Hotels" },
  { key: "itinerary", label: "Itineraries" },
];

function resolveItineraryThumb(itinerary: ItinerarySummaryItem): string {
  const days = (itinerary.days ?? []) as Partial<ItineraryDay>[];
  for (const day of days) {
    for (const act of day.activities ?? []) {
      const url = act.images?.[0]?.url;
      if (
        url &&
        (url.startsWith("https://") ||
          url.startsWith("http://") ||
          url.startsWith("/"))
      ) {
        return url;
      }
    }
  }
  const firstCity = days[0]?.city;
  return resolveCityFallbackImage(firstCity || itinerary.country);
}

function FavouritesGridSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="h-[360px] bg-[var(--panel-gray)] rounded-none rounded-br-[25px]"
        />
      ))}
    </div>
  );
}

function HotelFavouriteCard({
  entry,
  removing,
  onRemove,
}: {
  entry: FavouriteHotelEntry;
  removing: boolean;
  onRemove: (entry: FavouriteEntry) => void;
}) {
  const hotel = entry.item;
  const coverUrl = resolveHotelImages(hotel.images, hotel.city)[0];
  const location = [hotel.city, hotel.country].filter(Boolean).join(", ");
  const hasRating =
    typeof hotel.averageRating === "number" && hotel.averageRating > 0;

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white transition-colors duration-300 hover:border-[var(--ink)]">
      <div>
        <Link
          href={`/hotels/${hotel._id}`}
          transitionTypes={["nav-forward"]}
          className="block relative h-44 w-full overflow-hidden bg-[var(--panel-gray)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverUrl}
            alt={hotel.name}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        </Link>

        <div className="p-6 pb-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <BuildingsIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
              <span>Hotel</span>
            </span>
            {hasRating && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)] tabular-nums">
                <StarIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
                <span>{hotel.averageRating!.toFixed(1)}</span>
              </span>
            )}
          </div>

          <Link
            href={`/hotels/${hotel._id}`}
            transitionTypes={["nav-forward"]}
            className="block"
          >
            <h2 className="text-xl font-bold leading-tight tracking-[-0.015em] text-[var(--ink)] line-clamp-2 group-hover:underline underline-offset-4">
              {hotel.name}
            </h2>
          </Link>

          {location && (
            <p className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)]">
              <MapPinIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">{location}</span>
            </p>
          )}
        </div>
      </div>

      <div className="m-6 mt-5 pt-4 border-t border-[var(--rule)] flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={removing}
          onClick={() => onRemove(entry)}
          className={cn(
            "inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] bg-white cursor-pointer disabled:opacity-45",
            TACTILE_BUTTON
          )}
        >
          {removing ? (
            <RestartIcon className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <BookmarkIcon className="w-3.5 h-3.5" />
          )}
          <span>{removing ? "Removing…" : "Remove"}</span>
        </button>

        <Link
          href={`/hotels/${hotel._id}`}
          transitionTypes={["nav-forward"]}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink)] hover:text-[var(--terracotta)] transition-colors"
        >
          <span>View property</span>
          <ArrowUpRightIcon className="w-3.5 h-3.5" />
        </Link>
      </div>
    </article>
  );
}

function ItineraryFavouriteCard({
  entry,
  removing,
  onRemove,
}: {
  entry: FavouriteItineraryEntry;
  removing: boolean;
  onRemove: (entry: FavouriteEntry) => void;
}) {
  const itinerary = entry.item;
  const coverUrl = resolveItineraryThumb(itinerary);
  const route = itinerary.days?.length
    ? cityGroups(itinerary.days)
        .map((g) => g.city)
        .join(" · ")
    : null;

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white transition-colors duration-300 hover:border-[var(--ink)]">
      <div>
        <Link
          href={`/itineraries/public/${itinerary._id}`}
          transitionTypes={["nav-forward"]}
          className="block relative h-44 w-full overflow-hidden bg-[var(--panel-gray)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverUrl}
            alt={itinerary.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        </Link>

        <div className="p-6 pb-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CompassIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
              <span>Itinerary</span>
            </span>
            {itinerary.country && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPinIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{itinerary.country}</span>
              </span>
            )}
          </div>

          <Link
            href={`/itineraries/public/${itinerary._id}`}
            transitionTypes={["nav-forward"]}
            className="block"
          >
            <h2 className="text-xl font-bold leading-tight tracking-[-0.015em] text-[var(--ink)] line-clamp-2 break-words group-hover:underline underline-offset-4">
              {itinerary.title}
            </h2>
          </Link>

          {route && (
            <p className="text-sm text-[var(--muted)] line-clamp-1">{route}</p>
          )}

          {itinerary.startDate && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] tabular-nums">
              <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{formatItineraryDate(itinerary.startDate)}</span>
              {itinerary.days && itinerary.days.length > 0 && (
                <span>· {tripLength(itinerary.days)}</span>
              )}
            </p>
          )}
        </div>
      </div>

      <div className="m-6 mt-5 pt-4 border-t border-[var(--rule)] flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={removing}
          onClick={() => onRemove(entry)}
          className={cn(
            "inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] bg-white cursor-pointer disabled:opacity-45",
            TACTILE_BUTTON
          )}
        >
          {removing ? (
            <RestartIcon className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <BookmarkIcon className="w-3.5 h-3.5" />
          )}
          <span>{removing ? "Removing…" : "Remove"}</span>
        </button>

        <Link
          href={`/itineraries/public/${itinerary._id}`}
          transitionTypes={["nav-forward"]}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink)] hover:text-[var(--terracotta)] transition-colors"
        >
          <span>Open itinerary</span>
          <ArrowUpRightIcon className="w-3.5 h-3.5" />
        </Link>
      </div>
    </article>
  );
}

export function FavouritesClient() {
  const { user, isLoading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<FavouriteFilterType>("all");
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data: PaginatedFavouritesResponse;
    error: string | null;
  } | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);

  const requestKey = user ? `${user.id}:${activeTab}:${page}:${reloadNonce}` : "";
  const loading = Boolean(user) && result?.key !== requestKey;
  const data = result?.key === requestKey ? result.data : EMPTY_PAGE;
  const error = result?.key === requestKey ? result.error : null;

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;

    fetchFavourites({
      type: activeTab,
      page,
      limit: PAGE_SIZE,
    })
      .then((res) => {
        if (cancelled) return;
        setResult({ key: requestKey, data: res, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          key: requestKey,
          data: EMPTY_PAGE,
          error:
            err instanceof Error
              ? err.message
              : "We could not load your saved items.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, activeTab, page, requestKey]);

  async function handleRemove(entry: FavouriteEntry) {
    const key = `${entry.itemType}:${entry.itemId}`;
    if (removingKey) return;
    setRemovingKey(key);
    try {
      await removeFavourite(entry.itemType, entry.itemId);
      toast.success("Removed from your favourites.", {
        id: `favourite-${entry.itemType}`,
      });
      const nextPage = data.items.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        setReloadNonce((n) => n + 1);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not remove this item.",
        { id: `favourite-${entry.itemType}` }
      );
    } finally {
      setRemovingKey(null);
    }
  }

  if (authLoading) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-12 flex-1 w-full space-y-8">
        <div className="h-14 w-72 bg-[var(--panel-gray)] animate-pulse" />
        <FavouritesGridSkeleton />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex-1 px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24">
        <section className="max-w-2xl mx-auto border border-[var(--rule)] bg-white p-8 sm:p-12 rounded-none rounded-br-[30px]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Saved Collection
          </p>
          <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)]">
            Sign in to view your saved favourites.
          </h1>
          <p className="mt-4 text-sm text-[var(--muted)] leading-relaxed">
            Bookmark standout hotels and public itineraries so they stay ready
            whenever you plan your next trip.
          </p>
          <Link
            href="/login?returnTo=/favourites"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-7 text-sm font-bold text-white transition-colors"
          >
            <span>Sign in</span>
            <ArrowUpRightIcon className="w-4 h-4 text-white" />
          </Link>
        </section>
      </main>
    );
  }

  const itemLabel =
    activeTab === "hotel"
      ? "saved hotels"
      : activeTab === "itinerary"
        ? "saved itineraries"
        : "saved items";

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 sm:py-14 flex-1 w-full space-y-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--ink)] pb-8">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)] leading-none">
            Saved & Favourites
          </h1>
          <p className="text-sm text-[var(--muted)] max-w-xl">
            Revisit hotels and public itineraries you’ve bookmarked for future
            trips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/hotels"
            className="h-10 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Explore Hotels</span>
            <ArrowUpRightIcon className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/itineraries"
            className="h-10 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Browse Itineraries</span>
            <ArrowUpRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter saved favourites"
          className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)]"
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  if (tab.key !== activeTab) {
                    setActiveTab(tab.key);
                    setPage(1);
                  }
                }}
                className={cn(
                  "relative px-5 py-2 rounded-full text-xs font-bold cursor-pointer",
                  TACTILE_BUTTON,
                  selected
                    ? "text-white"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                )}
              >
                {selected && (
                  <SlidingTabIndicator
                    layoutId="favourites-filter-tab"
                    className="absolute inset-0 rounded-full bg-[var(--ink)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {!loading && !error && (
          <p className="text-xs font-medium text-[var(--muted)] tabular-nums">
            {data.total} {data.total === 1 ? "saved item" : "saved items"}
          </p>
        )}
      </div>

      {error ? (
        <div className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] p-6 rounded-none rounded-br-[24px] flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm font-medium text-[var(--status-alert)]">
            {error}
          </p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className={cn(
              "h-9 px-4 rounded-full bg-[var(--ink)] text-white text-xs font-semibold cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <FavouritesGridSkeleton />
      ) : data.items.length === 0 ? (
        <section className="border border-[var(--rule)] bg-white p-10 sm:p-14 rounded-none rounded-br-[28px] text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] mx-auto flex items-center justify-center text-[var(--ink)]">
            <BookmarkOutlineIcon className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-[var(--ink)]">
            {activeTab === "hotel"
              ? "No saved hotels yet"
              : activeTab === "itinerary"
                ? "No saved itineraries yet"
                : "Nothing saved yet"}
          </h2>
          <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
            {activeTab === "hotel"
              ? "Tap Save on any hotel page to keep properties you want to compare side by side."
              : activeTab === "itinerary"
                ? "Tap Save on any public itinerary to keep inspiration handy for your next journey."
                : "Use the Save button on any hotel or public itinerary to build your personal shortlist."}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {activeTab !== "itinerary" && (
              <Link
                href="/hotels"
                className="h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Explore Hotels</span>
                <ArrowUpRightIcon className="w-3.5 h-3.5 text-white" />
              </Link>
            )}
            {activeTab !== "hotel" && (
              <Link
                href="/itineraries"
                className={cn(
                  "h-11 px-6 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors",
                  activeTab === "itinerary"
                    ? "bg-[var(--ink)] hover:bg-[#303131] text-white"
                    : "border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)]"
                )}
              >
                <span>Browse Itineraries</span>
                <ArrowUpRightIcon className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.items.map((entry) => {
              const key = `${entry.itemType}:${entry.itemId}`;
              if (entry.itemType === "hotel") {
                return (
                  <HotelFavouriteCard
                    key={entry._id}
                    entry={entry}
                    removing={removingKey === key}
                    onRemove={handleRemove}
                  />
                );
              }
              return (
                <ItineraryFavouriteCard
                  key={entry._id}
                  entry={entry}
                  removing={removingKey === key}
                  onRemove={handleRemove}
                />
              );
            })}
          </div>

          <PaginationControls
            currentPage={data.page}
            totalPages={data.totalPages}
            totalItems={data.total}
            pageSize={PAGE_SIZE}
            itemLabel={itemLabel}
            onPageChange={setPage}
          />
        </>
      )}
    </main>
  );
}
