import Link from "next/link";
import { ArrowUpRightIcon, CalendarIcon, MapPinIcon } from "@/components/ui/icons";
import { resolveCityFallbackImage } from "@/lib/hotel-media";
import { cityGroups, formatItineraryDate, tripLength } from "@/lib/itinerary-format";
import type { ItineraryDay, ItinerarySummaryItem } from "@/types/itineraries";
import { VisibilityTag } from "./itinerary-ui";

const VERIFIED_LUXOR_COVER =
  "https://images.unsplash.com/photo-1683891043389-31a5ca0692f8?auto=format&fit=crop&w=1200&q=80";

const VERIFIED_EGYPT_COVERS = [
  "https://images.unsplash.com/photo-1668646998542-cec0ac69298a?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1678038592492-d73c063bb9e2?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1541769740-098e80269166?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1539768942893-daf53e448371?auto=format&fit=crop&w=1200&q=80",
];

function stableIndex(seed: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

function resolveItineraryCover(itinerary: ItinerarySummaryItem): string {
  const days = (itinerary.days ?? []) as Partial<ItineraryDay>[];
  for (const day of days) {
    for (const act of day.activities ?? []) {
      for (const img of act.images ?? []) {
        const firstUrl = img?.url?.trim();
        if (firstUrl && (firstUrl.startsWith("https://") || firstUrl.startsWith("http://") || firstUrl.startsWith("/"))) {
          return firstUrl;
        }
      }
    }
  }
  const titleLower = itinerary.title.toLowerCase();
  if (titleLower.includes("luxor")) {
    return VERIFIED_LUXOR_COVER;
  }
  if (itinerary.country?.toLowerCase().includes("egypt")) {
    if (titleLower.includes("nile explorer")) return VERIFIED_EGYPT_COVERS[0];
    if (titleLower.includes("circuit") || titleLower.includes("60-day")) return VERIFIED_EGYPT_COVERS[1];
    if (titleLower.includes("coastal") || titleLower.includes("alexandria")) return VERIFIED_EGYPT_COVERS[2];
    if (titleLower.includes("budget") || titleLower.includes("discovery")) return VERIFIED_EGYPT_COVERS[3];
    return VERIFIED_EGYPT_COVERS[stableIndex(itinerary._id || itinerary.title, VERIFIED_EGYPT_COVERS.length)];
  }
  const firstCity = days[0]?.city;
  if (firstCity) return resolveCityFallbackImage(firstCity);
  return resolveCityFallbackImage(itinerary.country);
}

export function ItineraryCard({
  itinerary,
  href,
  showVisibility,
}: {
  itinerary: ItinerarySummaryItem;
  href: string;
  showVisibility?: boolean;
}) {
  const validDays = (itinerary.days ?? []).filter((d) => typeof d?.city === "string" && d.city.trim().length > 0);
  const route = validDays.length ? cityGroups(validDays).map((g) => g.city).join(" · ") : null;
  const coverUrl = resolveItineraryCover(itinerary);

  return (
    <Link
      href={href}
      transitionTypes={["nav-forward"]}
      className="group flex flex-col justify-between overflow-hidden rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white transition-colors duration-300 hover:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
    >
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-[var(--panel-gray)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverUrl}
            alt={itinerary.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          {showVisibility && (
            <div className="absolute right-3 top-3">
              <VisibilityTag visibility={itinerary.visibility} />
            </div>
          )}
        </div>

        <div className="p-6 pb-0">
          <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
            <MapPinIcon className="h-4 w-4" />
            {itinerary.country}
          </p>
          <h3 className="mt-3 text-[clamp(21px,1.95vw,27px)] font-bold leading-tight tracking-[-0.015em] line-clamp-2 break-words text-[var(--ink)]">
            {itinerary.title}
          </h3>
          {route && <p className="mt-2.5 line-clamp-2 text-sm text-[var(--muted)]">{route}</p>}
          {itinerary.clonedFrom && (
            <p className="mt-2.5 text-xs text-[var(--muted)]">Adapted from “{itinerary.clonedFrom.originalTitle}”</p>
          )}
        </div>
      </div>

      <div className="m-6 mt-5 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-sm tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
          <CalendarIcon className="h-4 w-4 text-[var(--muted)]" />
          {formatItineraryDate(itinerary.startDate)}
          {itinerary.days && <span className="text-[var(--muted)]">· {tripLength(itinerary.days)}</span>}
        </span>
        <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

export function ItineraryGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-[360px] animate-pulse rounded-none rounded-br-[25px] bg-[var(--panel-gray)]" />
      ))}
    </div>
  );
}
