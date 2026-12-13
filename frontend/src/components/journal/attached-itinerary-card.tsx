import Link from "next/link";
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CompassIcon,
  MapPinIcon,
} from "@/components/ui/icons";
import type { AttachedItinerary } from "@/lib/journal-api";

const START_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatStartDate(rawDate: string): string | null {
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return START_DATE_FORMATTER.format(parsed);
}

export function AttachedItineraryCard({
  itinerary,
}: {
  itinerary: AttachedItinerary;
}) {
  const isPrivate = itinerary.visibility === "private";
  const href = isPrivate
    ? `/itineraries/${itinerary._id}`
    : `/itineraries/public/${itinerary._id}`;
  const destinationLabel =
    itinerary.countries && itinerary.countries.length > 0
      ? itinerary.countries.join(" · ")
      : itinerary.country;
  const formattedDate = formatStartDate(itinerary.startDate);
  const dayLabel =
    itinerary.dayCount === 1 ? "1 day" : `${itinerary.dayCount} days`;

  return (
    <section
      aria-label="Attached trip itinerary"
      className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white rounded-none rounded-br-[25px] p-6 sm:p-7 transition-colors"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
            <CompassIcon className="w-4 h-4 text-[var(--ink)] shrink-0" />
            <span>Trip Itinerary</span>
            {isPrivate && (
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--status-hold-bg)] text-[var(--status-hold)] normal-case tracking-normal">
                Private
              </span>
            )}
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)] break-words">
            {itinerary.title}
          </h2>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[var(--muted)]">
            {destinationLabel && (
              <span className="inline-flex items-center gap-1.5">
                <MapPinIcon className="w-4 h-4 text-[var(--ink)] shrink-0" />
                <span>{destinationLabel}</span>
              </span>
            )}

            <span className="tabular-nums font-medium text-[var(--ink)]">
              {dayLabel}
            </span>

            {formattedDate && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="w-4 h-4 text-[var(--ink)] shrink-0" />
                <span>Starts {formattedDate}</span>
              </span>
            )}
          </div>
        </div>

        <Link
          href={href}
          transitionTypes={["nav-forward"]}
          className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full border border-[var(--ink)] text-sm font-bold text-[var(--ink)] hover:bg-[var(--ink)] hover:text-white transition-colors shrink-0 group"
        >
          <span>View Itinerary</span>
          <ArrowUpRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>
    </section>
  );
}
