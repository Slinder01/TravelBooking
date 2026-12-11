import Link from "next/link";
import { ArrowUpRightIcon, CalendarIcon, MapPinIcon } from "@/components/ui/icons";
import { cityGroups, formatItineraryDate, tripLength } from "@/lib/itinerary-format";
import type { ItinerarySummaryItem } from "@/types/itineraries";
import { VisibilityTag } from "./itinerary-ui";

export function ItineraryCard({
  itinerary,
  href,
  showVisibility,
}: {
  itinerary: ItinerarySummaryItem;
  href: string;
  showVisibility?: boolean;
}) {
  const route = itinerary.days?.length ? cityGroups(itinerary.days).map((g) => g.city).join(" · ") : null;

  return (
    <Link
      href={href}
      className="group flex min-h-[220px] flex-col justify-between rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 transition-colors duration-300 hover:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
            <MapPinIcon className="h-4 w-4" />
            {itinerary.country}
          </p>
          {showVisibility && <VisibilityTag visibility={itinerary.visibility} />}
        </div>
        <h3 className="mt-4 text-[clamp(22px,2.05vw,29.5px)] font-bold leading-none tracking-[-0.01em] break-words">
          {itinerary.title}
        </h3>
        {route && <p className="mt-3 line-clamp-2 text-sm text-[var(--muted)]">{route}</p>}
        {itinerary.clonedFrom && (
          <p className="mt-3 text-xs text-[var(--muted)]">Adapted from “{itinerary.clonedFrom.originalTitle}”</p>
        )}
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-sm tabular-nums">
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
        <div key={i} className="h-[220px] animate-pulse rounded-none rounded-br-[25px] bg-[var(--panel-gray)]" />
      ))}
    </div>
  );
}
