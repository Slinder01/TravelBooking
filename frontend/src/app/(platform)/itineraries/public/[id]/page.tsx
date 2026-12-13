import { ContentActions } from "@/components/content-actions";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";
import { CopyButton } from "@/components/ui/micro-interactions";
import { FavouriteButton } from "@/components/ui/favourite-button";
import { CloneButton } from "@/components/itineraries/clone-button";
import { ItineraryDayView } from "@/components/itineraries/itinerary-day-view";
import { ItineraryExportActions } from "@/components/itineraries/itinerary-export-actions";
import { btnPrimary, EmptyState, Notice, pageInset } from "@/components/itineraries/itinerary-ui";
import { fetchPublicItinerary } from "@/lib/itineraries-server";
import { cityGroups, formatItineraryDate, tripLength } from "@/lib/itinerary-format";
import { cn } from "@/lib/utils";

type Params = Promise<{ id: string }>;

/** Public detail is cached and periodically revalidated (ISR-style), see fetchPublicItinerary. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const it = await fetchPublicItinerary(id).catch(() => null);
  if (!it) return { title: "Itinerary · Voya" };
  const cities = cityGroups(it.days).map((g) => g.city).join(", ");
  const description = `${tripLength(it.days)} in ${it.country}${cities ? `: ${cities}` : ""}. A day-by-day plan shared on Voya.`;
  return {
    title: `${it.title} · Voya itinerary`,
    description,
    openGraph: { title: it.title, description, type: "article" },
  };
}

async function PublicItinerary({ params }: { params: Params }) {
  const { id } = await params;
  let it: Awaited<ReturnType<typeof fetchPublicItinerary>>;
  try {
    it = await fetchPublicItinerary(id);
  } catch {
    return (
      <main className={cn(pageInset, "flex-1 py-20")}>
        <p className="mb-4 text-sm text-[var(--muted)]">Itineraries</p>
        <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">We couldn’t load this itinerary.</h1>
        <Notice tone="error" className="mt-6 max-w-xl">The itinerary service didn’t respond. Please try again in a moment.</Notice>
        <Link href="/itineraries" className={cn(btnPrimary, "mt-8")}>Browse itineraries</Link>
      </main>
    );
  }

  if (!it) {
    return (
      <main className={cn(pageInset, "flex-1 py-20")}>
        <p className="mb-4 text-sm text-[var(--muted)]">Itineraries</p>
        <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">This itinerary isn’t public.</h1>
        <p className="mt-4 max-w-xl text-[var(--muted)]">It may have been made private or removed by its author.</p>
        <Link href="/itineraries" className={cn(btnPrimary, "mt-8")}>Browse itineraries</Link>
      </main>
    );
  }

  const groups = cityGroups(it.days);
  const lastDay = it.days[it.days.length - 1];

  return (
    <main className={cn(pageInset, "flex-1 py-10 sm:py-14")}>
      <Link
        href="/itineraries"
        transitionTypes={["nav-back"]}
        className="inline-flex items-center gap-3 text-sm text-[var(--muted)] hover:text-[var(--ink)]"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--rule)]">
          <ArrowLeftIcon className="h-4 w-4" />
        </span>
        All itineraries
      </Link>

      <div className="mt-8 flex flex-col gap-6 border-b border-[var(--ink)] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="mb-4 text-sm text-[var(--muted)]">{it.country}</p>
          <h1 className="text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em] break-words">{it.title}</h1>
          <p className="mt-4 text-[15px] text-[var(--muted)] tabular-nums">
            {tripLength(it.days)} · {formatItineraryDate(it.startDate)}
            {lastDay && <> – {formatItineraryDate(lastDay.date)}</>}
          </p>
          {groups.length > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-[var(--ink)]">
              {groups.slice(0, 8).map((g, idx) => (
                <span key={`${g.city}-${g.from}`} className="inline-flex items-center gap-2">
                  {idx > 0 && <ArrowRightIcon className="h-3.5 w-3.5 text-[var(--muted)] shrink-0" />}
                  <span>{g.city}</span>
                </span>
              ))}
              {groups.length > 8 && (
                <span className="text-sm text-[var(--muted)]">
                  · +{groups.length - 8} more stops
                </span>
              )}
            </p>
          )}
          {it.clonedFrom && (
            <p className="mt-3 text-sm text-[var(--muted)]">Adapted from “{it.clonedFrom.originalTitle}”.</p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <ContentActions type="itinerary" id={it._id} />
            <FavouriteButton itemType="itinerary" itemId={it._id} size="sm" />
            <CopyButton
              value={`/itineraries/public/${it._id}`}
              variant="share"
              label="Share"
              copiedLabel="Copied"
              toastMessage="Itinerary link copied."
              ariaLabel="Copy itinerary link"
              className="h-9 px-3.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] bg-white text-xs font-semibold text-[var(--ink)]"
            />
            <ItineraryExportActions itineraryId={it._id} title={it.title} size="sm" />
          </div>
          <CloneButton itineraryId={it._id} />
          <p className="max-w-[280px] text-xs text-[var(--muted)] lg:text-right">
            Saves a private copy to your account. The original author stays credited.
          </p>
        </div>
      </div>

      <div className="mt-12">
        {it.days.length === 0 ? (
          <EmptyState title="No days planned yet">The author hasn’t added any days to this itinerary.</EmptyState>
        ) : (
          <ItineraryDayView days={it.days} />
        )}
      </div>
    </main>
  );
}

export default function PublicItineraryPage({ params }: { params: Params }) {
  return (
    <PageTransition>
      <SuspenseReveal
        fallback={
          <main className={cn(pageInset, "flex-1 animate-pulse py-14")}>
            <div className="h-10 w-40 bg-[var(--panel-gray)]" />
            <div className="mt-8 h-24 w-2/3 bg-[var(--panel-gray)]" />
            <div className="mt-12 h-80 bg-[var(--panel-gray)]" />
          </main>
        }
      >
        <PublicItinerary params={params} />
      </SuspenseReveal>
    </PageTransition>
  );
}
