"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftIcon, ArrowUpRightIcon, PlusIcon } from "@/components/ui/icons";
import { useAuth } from "@/components/providers/auth-provider";
import { itinerariesApi } from "@/lib/itineraries-api";
import { cityGroups, formatItineraryDate, toDateInputValue, tripLength } from "@/lib/itinerary-format";
import { cn } from "@/lib/utils";
import type { Itinerary, ItineraryDay } from "@/types/itineraries";
import { BudgetSummaryPanel, TransportPanel } from "./budget-panels";
import { DayCard, type RunAction } from "./day-card";
import { btnDanger, btnOutline, btnPrimary, EmptyState, inputClass, labelClass, pageInset, VisibilityTag } from "./itinerary-ui";
import { TravelSuggestions } from "./travel-suggestions";

export function ItineraryEditor({ initial }: { initial: Itinerary }) {
  const router = useRouter();
  const { user } = useAuth();
  const [it, setIt] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);   // bumps the budget summary after any change

  const id = it._id;

  /** Runs a mutation, then reloads the itinerary so day numbers, dates and totals stay consistent. */
  const run: RunAction = useCallback(
    async (action, success) => {
      setBusy(true);
      try {
        const result = await action();
        const fresh = result && typeof result === "object" && "days" in (result as object)
          ? (result as Itinerary)
          : await itinerariesApi.get(id);
        setIt(fresh);
        setVersion((v) => v + 1);
        if (success) toast.success(success);
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [id]
  );

  const moveDay = (from: number, to: number) => {
    const ids = it.days.map((d) => d._id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    run(() => itinerariesApi.reorderDays(id, ids), "Days reordered");
  };

  const deleteDay = (day: ItineraryDay) => {
    if (!window.confirm(`Delete Day ${day.dayNumber} in ${day.city}? Its activities, photos and costs will be removed.`)) return;
    run(() => itinerariesApi.removeDay(id, day._id), "Day deleted");
  };

  const deleteItinerary = async () => {
    if (!window.confirm(`Delete “${it.title}”? This removes every day, activity, photo and cost. It can’t be undone.`)) return;
    setBusy(true);
    try {
      await itinerariesApi.remove(id);
      toast.success("Itinerary deleted");
      router.replace("/itineraries/mine");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the itinerary.");
      setBusy(false);
    }
  };

  const groups = cityGroups(it.days);
  const cities = [...new Set(it.days.map((d) => d.city))];
  const lastDay = it.days[it.days.length - 1];

  return (
    <main className={cn(pageInset, "flex-1 py-10 sm:py-14")}>
      <Link href="/itineraries/mine" className="inline-flex items-center gap-3 text-sm text-[var(--muted)] hover:text-[var(--ink)]">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--rule)]">
          <ArrowLeftIcon className="h-4 w-4" />
        </span>
        My itineraries
      </Link>

      <DetailsHeader it={it} busy={busy} run={run} />

      {it.clonedFrom && (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Adapted from{" "}
          <Link href={`/itineraries/public/${it.clonedFrom.itineraryId}`} className="font-semibold text-[var(--ink)] underline underline-offset-4">
            {it.clonedFrom.originalTitle}
          </Link>{" "}
          by another Voya traveler.
        </p>
      )}

      {groups.length > 0 && (
        <p className="mt-6 flex flex-wrap gap-x-2 gap-y-1 text-sm tabular-nums">
          {groups.map((g, i) => (
            <span key={`${g.city}-${g.from}`} className="text-[var(--muted)]">
              {i > 0 && <span className="mr-2">→</span>}
              <span className="font-semibold text-[var(--ink)]">{g.city}</span> {g.from === g.to ? `Day ${g.from}` : `Days ${g.from}–${g.to}`}
            </span>
          ))}
        </p>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-[60px]">
        {/* Days */}
        <div className="min-w-0 space-y-5">
          {it.days.length === 0 ? (
            <EmptyState title="Start with your first day">
              Pick the city you’ll be in on {formatItineraryDate(it.startDate)}. Dates follow the order of your days automatically.
            </EmptyState>
          ) : (
            it.days.map((day, index) => {
              const startsCity = index === 0 || it.days[index - 1].city.trim().toLowerCase() !== day.city.trim().toLowerCase();
              const group = groups.find((g) => g.from === day.dayNumber);
              return (
                <div key={day._id}>
                  {startsCity && group && (
                    <p className="mb-3 mt-2 text-[13px] font-semibold text-[var(--muted)] tabular-nums">
                      {group.city} · {group.from === group.to ? "1 day" : `${group.to - group.from + 1} days`}
                    </p>
                  )}
                  <DayCard
                    key={`${day._id}-${day.city}`}
                    itineraryId={id}
                    day={day}
                    index={index}
                    total={it.days.length}
                    busy={busy}
                    run={run}
                    onMove={moveDay}
                    onDelete={deleteDay}
                    onCityChange={(d, city) => run(() => itinerariesApi.updateDay(id, d._id, city), "City updated")}
                  />
                </div>
              );
            })
          )}

          <AddDayForm
            key={it.days.length}
            busy={busy}
            defaultCity={lastDay?.city ?? ""}
            dayCount={it.days.length}
            onAdd={(city, position) => run(() => itinerariesApi.addDay(id, city, position), "Day added")}
          />
        </div>

        {/* Side panels */}
        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <BudgetSummaryPanel itineraryId={id} version={version} defaultCurrency={user?.preferredCurrency || "USD"} />
          <TransportPanel key={cities.join("|")} itineraryId={id} costs={it.transportCosts} cities={cities} busy={busy} run={run} />
          <TravelSuggestions key={version} itineraryId={id} hasDays={it.days.length > 0} />
          <div className="border-t border-[var(--rule)] pt-5">
            <button type="button" onClick={deleteItinerary} disabled={busy} className={btnDanger}>Delete itinerary</button>
          </div>
        </aside>
      </div>
    </main>
  );
}

function DetailsHeader({ it, busy, run }: { it: Itinerary; busy: boolean; run: RunAction }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(it.title);
  const [country, setCountry] = useState(it.country);
  const [startDate, setStartDate] = useState(toDateInputValue(it.startDate));
  const isPublic = it.visibility === "public";

  const toggleVisibility = () => {
    const next = isPublic ? "private" : "public";
    const message = next === "public"
      ? "Make this itinerary public? Anyone will be able to find, view and copy it."
      : "Make this itinerary private? It will disappear from public search.";
    if (!window.confirm(message)) return;
    run(() => itinerariesApi.update(it._id, { visibility: next }), next === "public" ? "Itinerary is now public" : "Itinerary is now private");
  };

  if (editing) {
    return (
      <form
        className="mt-8 grid gap-4 border-b border-[var(--ink)] pb-8 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await run(() => itinerariesApi.update(it._id, { title: title.trim(), country: country.trim(), startDate }), "Details saved");
          if (ok) setEditing(false);
        }}
      >
        <label className={labelClass}>Title<input className={cn(inputClass, "mt-2")} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} /></label>
        <label className={labelClass}>Country<input className={cn(inputClass, "mt-2")} value={country} onChange={(e) => setCountry(e.target.value)} required /></label>
        <label className={labelClass}>Start date<input type="date" className={cn(inputClass, "mt-2 tabular-nums")} value={startDate} onChange={(e) => setStartDate(e.target.value)} required /></label>
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={btnPrimary}>Save</button>
          <button type="button" onClick={() => setEditing(false)} className={btnOutline}>Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-8 flex flex-col gap-6 border-b border-[var(--ink)] pb-8 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="mb-4 flex items-center gap-3 text-sm text-[var(--muted)]">
          <span>{it.country}</span>
          <VisibilityTag visibility={it.visibility} />
        </div>
        <h1 className="text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em] break-words">{it.title}</h1>
        <p className="mt-4 text-[15px] text-[var(--muted)] tabular-nums">
          From {formatItineraryDate(it.startDate, { weekday: "short" })} · {tripLength(it.days)}
          {it.days.length > 0 && <> · until {formatItineraryDate(it.days[it.days.length - 1].date)}</>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEditing(true)} disabled={busy} className={btnOutline}>Edit details</button>
        <button type="button" onClick={toggleVisibility} disabled={busy} className={btnOutline}>{isPublic ? "Make private" : "Make public"}</button>
        {isPublic && (
          <Link href={`/itineraries/public/${it._id}`} className={btnOutline}>
            Public page <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
}

function AddDayForm({
  busy,
  defaultCity,
  dayCount,
  onAdd,
}: {
  busy: boolean;
  defaultCity: string;
  dayCount: number;
  onAdd: (city: string, position?: number) => Promise<boolean>;
}) {
  const [city, setCity] = useState(defaultCity);
  const [position, setPosition] = useState("");

  return (
    <form
      className="flex flex-col gap-3 rounded-none rounded-br-[25px] border border-dashed border-[var(--ink)]/40 p-5 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!city.trim()) return;
        onAdd(city.trim(), position ? Number(position) : undefined);
      }}
    >
      <label className={cn(labelClass, "flex-1")}>
        City for the new day
        <input className={cn(inputClass, "mt-2")} value={city} onChange={(e) => setCity(e.target.value)} required placeholder="Cairo" />
      </label>
      {dayCount > 0 && (
        <label className={cn(labelClass, "sm:w-40")}>
          Insert as day
          <select className={cn(inputClass, "mt-2 tabular-nums")} value={position} onChange={(e) => setPosition(e.target.value)}>
            <option value="">At the end</option>
            {Array.from({ length: dayCount }, (_, i) => <option key={i} value={i + 1}>Day {i + 1}</option>)}
          </select>
        </label>
      )}
      <button type="submit" disabled={busy} className={btnPrimary}>
        <PlusIcon className="h-4 w-4" /> Add day
      </button>
    </form>
  );
}
