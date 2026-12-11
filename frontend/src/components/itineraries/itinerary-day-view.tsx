import { ClockIcon, MapPinIcon } from "@/components/ui/icons";
import { cityGroups, formatItineraryDate } from "@/lib/itinerary-format";
import type { ItineraryDay } from "@/types/itineraries";

/** Read-only day-by-day plan used on public itinerary pages. */
export function ItineraryDayView({ days }: { days: ItineraryDay[] }) {
  const groups = cityGroups(days);
  return (
    <div className="space-y-12">
      {groups.map((group) => (
        <section key={`${group.city}-${group.from}`}>
          <div className="flex items-baseline justify-between gap-4 border-t border-[var(--ink)] pt-5">
            <h2 className="text-[clamp(26px,2.54vw,36.6px)] font-bold leading-none tracking-[-0.01em]">{group.city}</h2>
            <span className="text-sm text-[var(--muted)] tabular-nums">
              {group.from === group.to ? `Day ${group.from}` : `Days ${group.from}–${group.to}`}
            </span>
          </div>
          <ol className="mt-6 space-y-8">
            {days
              .filter((d) => d.dayNumber >= group.from && d.dayNumber <= group.to)
              .map((day) => (
                <li key={day._id} className="grid gap-4 sm:grid-cols-[140px_1fr]">
                  <div>
                    <p className="text-[22px] font-bold leading-none tracking-[-0.01em] tabular-nums">Day {day.dayNumber}</p>
                    <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">{formatItineraryDate(day.date, { weekday: "short" })}</p>
                  </div>
                  {day.activities.length === 0 ? (
                    <p className="text-sm text-[var(--muted)]">A free day to explore {day.city}.</p>
                  ) : (
                    <ul className="space-y-5">
                      {day.activities.map((a) => (
                        <li key={a._id} className="border-l-2 border-[var(--ink)] pl-4">
                          <p className="flex flex-wrap items-baseline gap-x-2 text-[17px] font-semibold">
                            {a.startTime && (
                              <span className="inline-flex items-center gap-1 text-[13px] font-normal text-[var(--muted)] tabular-nums">
                                <ClockIcon className="h-3.5 w-3.5" />
                                {a.startTime}
                              </span>
                            )}
                            {a.title}
                          </p>
                          {a.location && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[13px] text-[var(--muted)]">
                              <MapPinIcon className="h-3.5 w-3.5" /> {a.location}
                            </p>
                          )}
                          {a.description && <p className="mt-2 max-w-2xl text-[15px] leading-snug text-[var(--ink)]/80">{a.description}</p>}
                          {a.images?.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {a.images.map((img) => (
                                // eslint-disable-next-line @next/next/no-img-element -- user uploads served by the backend
                                <img key={img._id} src={img.url} alt={`${a.title} photo`} loading="lazy" className="h-28 w-40 rounded-none rounded-br-[25px] object-cover" />
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
