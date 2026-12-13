"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { HotelSelectDropdown } from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CloseIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { CountryPicker } from "./country-picker";
import { itinerariesApi } from "@/lib/itineraries-api";
import { cityGroups, formatItineraryDate, toDateInputValue, tripLength } from "@/lib/itinerary-format";
import { cn } from "@/lib/utils";
import type { Itinerary, ItineraryDay } from "@/types/itineraries";
import { BudgetSummaryPanel, TransportPanel } from "./budget-panels";
import { DayCard, type RunAction } from "./day-card";
import { ItineraryExportActions } from "./itinerary-export-actions";
import { LinkedBookingsPanel } from "./linked-bookings-panel";
import {
  btnDanger,
  btnOutline,
  btnPrimary,
  EmptyState,
  inputClass,
  labelClass,
  pageInset,
  VisibilityTag,
} from "./itinerary-ui";
import { TravelSuggestions } from "./travel-suggestions";

type ConfirmModalState =
  | {
      title: string;
      body: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => Promise<void> | void;
    }
  | null;

export function ItineraryEditor({ initial }: { initial: Itinerary }) {
  const router = useRouter();
  const { currency } = useCurrency();
  const [it, setIt] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0); // bumps the budget summary after any change
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>(null);

  const id = it._id;

  /** Runs a mutation, then reloads the itinerary so day numbers, dates and totals stay consistent. */
  const run: RunAction = useCallback(
    async (action, success) => {
      setBusy(true);
      try {
        const result = await action();
        const fresh =
          result && typeof result === "object" && "days" in (result as object)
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

  const requestDeleteDay = (day: ItineraryDay) => {
    setConfirmModal({
      title: `Delete Day ${day.dayNumber} in ${day.city}?`,
      body: "All activities, photos, and costs scheduled for this day will be permanently removed.",
      confirmLabel: "Delete day",
      danger: true,
      onConfirm: async () => {
        const ok = await run(() => itinerariesApi.removeDay(id, day._id), "Day deleted");
        if (ok) setConfirmModal(null);
      },
    });
  };

  const requestDeleteItinerary = () => {
    setConfirmModal({
      title: `Delete “${it.title}”?`,
      body: "This removes every day, activity, photo, and cost in this trip. This action cannot be undone.",
      confirmLabel: "Delete itinerary",
      danger: true,
      onConfirm: async () => {
        setBusy(true);
        try {
          await itinerariesApi.remove(id);
          setConfirmModal(null);
          toast.success("Itinerary deleted");
          router.replace("/itineraries/mine");
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not delete the itinerary.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const groups = cityGroups(it.days);
  const cities = [...new Set(it.days.map((d) => d.city))];
  const lastDay = it.days[it.days.length - 1];

  return (
    <main className={cn(pageInset, "flex-1 py-10 sm:py-14")}>
      <Link
        href="/itineraries/mine"
        transitionTypes={["nav-back"]}
        className="inline-flex items-center gap-3 text-sm text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] transition-colors">
          <ArrowLeftIcon className="h-4 w-4" />
        </span>
        My itineraries
      </Link>

      <DetailsHeader it={it} busy={busy} run={run} onRequestConfirm={setConfirmModal} />

      {it.clonedFrom && (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Adapted from{" "}
          <Link
            href={`/itineraries/public/${it.clonedFrom.itineraryId}`}
            className="font-semibold text-[var(--ink)] underline underline-offset-4"
          >
            {it.clonedFrom.originalTitle}
          </Link>{" "}
          by another Voya traveler.
        </p>
      )}

      {groups.length > 0 && (
        <p className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm tabular-nums">
          {groups.map((g, i) => (
            <span key={`${g.city}-${g.from}`} className="inline-flex items-center text-[var(--muted)]">
              {i > 0 && <ArrowRightIcon className="mr-2 h-3.5 w-3.5 text-[var(--muted)]" />}
              <span className="font-semibold text-[var(--ink)] mr-1">{g.city}</span>
              {g.from === g.to ? `Day ${g.from}` : `Days ${g.from}–${g.to}`}
            </span>
          ))}
        </p>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-[60px]">
        {/* Days */}
        <div className="min-w-0 space-y-5">
          {it.days.length === 0 ? (
            <EmptyState title="Start with your first day">
              Pick the city you’ll be in on {formatItineraryDate(it.startDate)}. Dates follow the order of your days automatically.
            </EmptyState>
          ) : (
            it.days.map((day, index) => {
              const startsCity =
                index === 0 ||
                it.days[index - 1].city.trim().toLowerCase() !== day.city.trim().toLowerCase();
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
                    onDelete={requestDeleteDay}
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
          <BudgetSummaryPanel itineraryId={id} version={version} defaultCurrency={currency || "EGP"} />
          <LinkedBookingsPanel
            itineraryId={id}
            days={it.days}
            linkedBookings={it.linkedBookings ?? []}
            busy={busy}
            run={run}
          />
          <TransportPanel
            key={cities.join("|")}
            itineraryId={id}
            costs={it.transportCosts}
            cities={cities}
            busy={busy}
            run={run}
          />
          <TravelSuggestions key={`${it.country}|${cities.join("|")}`} itineraryId={id} days={it.days} />
          <div className="border-t border-[var(--rule)] pt-5">
            <button type="button" onClick={requestDeleteItinerary} disabled={busy} className={btnDanger}>
              Delete itinerary
            </button>
          </div>
        </aside>
      </div>

      {/* In-app Editorial Confirmation Modal */}
      <AnimatePresence>
        {confirmModal && (
          <m.div
            key="itinerary-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label={confirmModal.title}
            onClick={() => setConfirmModal(null)}
          >
            <m.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 4 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="w-full max-w-md border border-[var(--ink)] bg-white rounded-none rounded-br-[28px] p-6 sm:p-7 shadow-[0_24px_60px_rgba(32,33,33,0.2)] space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                  {confirmModal.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  aria-label="Close dialog"
                  className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[var(--muted)]">{confirmModal.body}</p>
              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className={btnOutline}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => confirmModal.onConfirm()}
                  className={
                    confirmModal.danger
                      ? "inline-flex h-11 shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-full bg-[var(--status-alert)] px-6 text-sm font-semibold text-white transition-[transform,opacity] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:opacity-90 active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100 cursor-pointer"
                      : btnPrimary
                  }
                >
                  {confirmModal.confirmLabel}
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function DetailsEditForm({
  it,
  busy,
  run,
  onCancel,
  onSaved,
}: {
  it: Itinerary;
  busy: boolean;
  run: RunAction;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(() => it.title);
  const [countries, setCountries] = useState<string[]>(() => it.countries ?? [it.country]);
  const [startDate, setStartDate] = useState(() => toDateInputValue(it.startDate));

  return (
    <form
      className="mt-8 grid gap-4 border-b border-[var(--ink)] pb-8 lg:grid-cols-[1fr_2fr_1fr_auto] sm:items-end"
      action={async () => {
        const ok = await run(
          () => itinerariesApi.update(it._id, { title: title.trim(), countries, startDate }),
          "Details saved"
        );
        if (ok) onSaved();
      }}
    >
      <label className={labelClass}>
        Title
        <input
          className={cn(inputClass, "mt-2")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={100}
        />
      </label>

      <CountryPicker value={countries} onChange={setCountries} />

      <div>
        <span className={labelClass}>Start date</span>
        <div className="mt-2">
          <EditorialDatePicker
            value={startDate}
            onChange={setStartDate}
            label="Start date"
            placeholder="Select start date"
          />
        </div>
      </div>

      <div className="flex gap-2">
        <button type="submit" disabled={busy || !countries.length} className={btnPrimary}>
          Save
        </button>
        <button type="button" onClick={onCancel} className={btnOutline}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function DetailsHeader({
  it,
  busy,
  run,
  onRequestConfirm,
}: {
  it: Itinerary;
  busy: boolean;
  run: RunAction;
  onRequestConfirm: (state: ConfirmModalState) => void;
}) {
  const [editing, setEditing] = useState(false);
  const isPublic = it.visibility === "public";

  const toggleVisibility = () => {
    const next = isPublic ? "private" : "public";
    onRequestConfirm({
      title: next === "public" ? "Publish this itinerary?" : "Make this itinerary private?",
      body:
        next === "public"
          ? "Anyone on Voya will be able to find, view, and adapt a copy of this itinerary."
          : "This itinerary will be hidden from public search and only visible to you.",
      confirmLabel: next === "public" ? "Make public" : "Make private",
      onConfirm: async () => {
        onRequestConfirm(null);
        await run(
          () => itinerariesApi.update(it._id, { visibility: next }),
          next === "public" ? "Itinerary is now public" : "Itinerary is now private"
        );
      },
    });
  };

  if (editing) {
    return (
      <DetailsEditForm
        key={it._id}
        it={it}
        busy={busy}
        run={run}
        onCancel={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="mt-8 flex flex-col gap-6 border-b border-[var(--ink)] pb-8 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="mb-4 flex items-center gap-3 text-sm text-[var(--muted)]">
          <span>{it.country}</span>
          <VisibilityTag visibility={it.visibility} />
        </div>
        <h1 className="text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em] break-words">
          {it.title}
        </h1>
        <p className="mt-4 text-[15px] text-[var(--muted)] tabular-nums">
          From {formatItineraryDate(it.startDate, { weekday: "short" })} · {tripLength(it.days)}
          {it.days.length > 0 && <> · until {formatItineraryDate(it.days[it.days.length - 1].date)}</>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 print:hidden">
        <ItineraryExportActions itineraryId={it._id} title={it.title} disabled={busy} />
        <button type="button" onClick={() => setEditing(true)} disabled={busy} className={btnOutline}>
          Edit details
        </button>
        <button type="button" onClick={toggleVisibility} disabled={busy} className={btnOutline}>
          {isPublic ? "Make private" : "Make public"}
        </button>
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

  const positionOptions = useMemo(
    () => [
      { value: "", label: "At the end", sublabel: `Add as Day ${dayCount + 1}` },
      ...Array.from({ length: dayCount }, (_, i) => ({
        value: String(i + 1),
        label: `Insert as Day ${i + 1}`,
      })),
    ],
    [dayCount]
  );

  return (
    <form
      className="flex flex-col gap-3 rounded-none rounded-br-[25px] border border-dashed border-[var(--ink)]/40 bg-white p-5 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!city.trim()) return;
        onAdd(city.trim(), position ? Number(position) : undefined);
      }}
    >
      <label className={cn(labelClass, "flex-1")}>
        City for the new day
        <input
          className={cn(inputClass, "mt-2")}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          required
          placeholder="Cairo"
        />
      </label>
      {dayCount > 0 && (
        <div className="sm:w-48">
          <span className={labelClass}>Position</span>
          <div className="mt-2">
            <HotelSelectDropdown
              ariaLabel="Select day position"
              value={position}
              options={positionOptions}
              onChange={setPosition}
            />
          </div>
        </div>
      )}
      <button type="submit" disabled={busy} className={btnPrimary}>
        <PlusIcon className="h-4 w-4" /> Add day
      </button>
    </form>
  );
}
