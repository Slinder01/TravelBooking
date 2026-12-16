"use client";

import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import { HotelSelectDropdown } from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { EditorialNumberInput } from "@/components/ui/editorial-number-input";
import { EditorialTimePicker } from "@/components/ui/editorial-time-picker";
import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ClockIcon,
  CloseIcon,
  MapPinIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { itinerariesApi } from "@/lib/itineraries-api";
import { formatItineraryDate, formatMoney } from "@/lib/itinerary-format";
import { orderCurrencies, useCurrencies } from "@/lib/use-currencies";
import { cn } from "@/lib/utils";
import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_LABELS,
  type Activity,
  type ActivityImage,
  type BudgetCategory,
  type ItineraryDay,
} from "@/types/itineraries";
import { btnIcon, btnOutline, btnPrimary, inputClass, labelClass } from "./itinerary-ui";

export type RunAction = (action: () => Promise<unknown>, success?: string) => Promise<boolean>;

interface DayCardProps {
  itineraryId: string;
  day: ItineraryDay;
  index: number;
  total: number;
  busy: boolean;
  run: RunAction;
  onMove: (from: number, to: number) => void;
  onDelete: (day: ItineraryDay) => void;
  onCityChange: (day: ItineraryDay, city: string) => void;
}

export function DayCard({
  itineraryId,
  day,
  index,
  total,
  busy,
  run,
  onMove,
  onDelete,
  onCityChange,
}: DayCardProps) {
  const [editingCity, setEditingCity] = useState(false);
  const [city, setCity] = useState(day.city);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [confirmRemoveBudgetId, setConfirmRemoveBudgetId] = useState<string | null>(null);
  const dayBudgetTotals = groupTotals(day.budgets);

  return (
    <article className="border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white overflow-hidden">
      {/* Day header */}
      <header className="flex flex-wrap items-center gap-4 border-b border-[var(--rule)] px-5 py-4 sm:px-6">
        <div className="flex min-w-[88px] flex-col">
          <span className="text-[22px] font-bold leading-none tracking-[-0.01em] tabular-nums">
            Day {day.dayNumber}
          </span>
          <span className="mt-1 text-xs text-[var(--muted)] tabular-nums">
            {formatItineraryDate(day.date, { weekday: "short" })}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          {editingCity ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!city.trim()) return;
                onCityChange(day, city.trim());
                setEditingCity(false);
              }}
            >
              <input
                aria-label="City"
                className={cn(inputClass, "h-10")}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                autoFocus
                required
              />
              <button type="submit" disabled={busy} className={cn(btnPrimary, "h-10 px-4")}>
                {busy ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCity(day.city);
                  setEditingCity(false);
                }}
                className={cn(btnOutline, "h-10 px-4")}
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditingCity(true)}
              className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink)] hover:underline underline-offset-4 cursor-pointer"
              title="Change city"
            >
              <MapPinIcon className="h-4 w-4 text-[var(--terracotta)]" />
              {day.city}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className={btnIcon}
            disabled={busy || index === 0}
            onClick={() => onMove(index, index - 1)}
            aria-label={`Move day ${day.dayNumber} earlier`}
          >
            <CaretDownIcon className="h-4 w-4 rotate-180" />
          </button>
          <button
            type="button"
            className={btnIcon}
            disabled={busy || index === total - 1}
            onClick={() => onMove(index, index + 1)}
            aria-label={`Move day ${day.dayNumber} later`}
          >
            <CaretDownIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={cn(btnIcon, "hover:border-[var(--status-alert)] hover:text-[var(--status-alert)]")}
            disabled={busy}
            onClick={() => onDelete(day)}
            aria-label={`Delete day ${day.dayNumber}`}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="grid gap-0 lg:grid-cols-[1fr_310px]">
        {/* Activities */}
        <section className="px-5 py-5 sm:px-6 lg:border-r lg:border-[var(--rule)]">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold">Activities</h3>
            {!showActivityForm && (
              <button
                type="button"
                onClick={() => setShowActivityForm(true)}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--ink)] hover:underline underline-offset-4 cursor-pointer"
              >
                <PlusIcon className="h-3.5 w-3.5" /> Add activity
              </button>
            )}
          </div>

          {day.activities.length === 0 && !showActivityForm && (
            <p className="mt-3 text-sm text-[var(--muted)]">Nothing planned yet for this day.</p>
          )}

          <ul className="mt-3 space-y-4">
            {day.activities.map((activity) => (
              <ActivityItem key={activity._id} activity={activity} busy={busy} run={run} />
            ))}
          </ul>

          {showActivityForm && (
            <ActivityForm
              busy={busy}
              onCancel={() => setShowActivityForm(false)}
              onSubmit={async (values) => {
                const ok = await run(() => itinerariesApi.addActivity(itineraryId, day._id, values), "Activity added");
                if (ok) setShowActivityForm(false);
              }}
            />
          )}
        </section>

        {/* Budget */}
        <section className="border-t border-[var(--rule)] bg-[var(--panel-gray)]/35 px-5 py-5 sm:px-6 lg:border-t-0">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold">Day budget</h3>
            {!showBudgetForm && (
              <button
                type="button"
                onClick={() => setShowBudgetForm(true)}
                className="inline-flex items-center gap-1 text-[13px] font-semibold hover:underline underline-offset-4 cursor-pointer"
              >
                <PlusIcon className="h-3.5 w-3.5" /> Add
              </button>
            )}
          </div>

          {day.budgets.length === 0 && !showBudgetForm && (
            <p className="mt-3 text-sm text-[var(--muted)]">No costs recorded.</p>
          )}

          <ul className="mt-3 divide-y divide-[var(--rule)]">
            {day.budgets.map((entry) =>
              editingBudgetId === entry._id ? (
                <li key={entry._id} className="py-1">
                  <BudgetForm
                    busy={busy}
                    initial={entry}
                    onCancel={() => setEditingBudgetId(null)}
                    onSubmit={async (values) => {
                      const ok = await run(() => itinerariesApi.updateBudget(entry._id, values), "Cost updated");
                      if (ok) setEditingBudgetId(null);
                    }}
                  />
                </li>
              ) : (
                <li key={entry._id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{BUDGET_CATEGORY_LABELS[entry.category] ?? entry.category}</p>
                    {entry.note && <p className="truncate text-xs text-[var(--muted)]">{entry.note}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {confirmRemoveBudgetId === entry._id ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmRemoveBudgetId(null);
                            run(() => itinerariesApi.removeBudget(entry._id), "Cost removed");
                          }}
                          className="text-xs font-semibold text-[var(--status-alert)] hover:underline underline-offset-4 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveBudgetId(null)}
                          className="text-xs text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="tabular-nums">{formatMoney(entry.amount, entry.currency)}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditingBudgetId(entry._id)}
                          className="text-xs font-semibold hover:underline underline-offset-4 disabled:opacity-40 cursor-pointer"
                          aria-label="Edit cost"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmRemoveBudgetId(entry._id)}
                          className="text-[var(--muted)] hover:text-[var(--status-alert)] disabled:opacity-40 cursor-pointer"
                          aria-label="Remove cost"
                        >
                          <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              )
            )}
          </ul>

          {dayBudgetTotals.length > 0 && (
            <p className="mt-2 border-t border-[var(--ink)] pt-2 text-right text-sm font-semibold tabular-nums">
              {dayBudgetTotals.map(([cur, sum]) => formatMoney(sum, cur)).join(" + ")}
            </p>
          )}

          {showBudgetForm && (
            <BudgetForm
              busy={busy}
              onCancel={() => setShowBudgetForm(false)}
              onSubmit={async (values) => {
                const ok = await run(() => itinerariesApi.addBudget(itineraryId, day._id, values), "Cost added");
                if (ok) setShowBudgetForm(false);
              }}
            />
          )}
        </section>
      </div>
    </article>
  );
}

function groupTotals(entries: { amount: number; currency: string }[]) {
  const map = new Map<string, number>();
  for (const e of entries) map.set(e.currency, (map.get(e.currency) ?? 0) + e.amount);
  return [...map.entries()];
}

function ActivityItem({ activity, busy, run }: { activity: Activity; busy: boolean; run: RunAction }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteImageId, setConfirmDeleteImageId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (editing) {
    return (
      <li>
        <ActivityForm
          busy={busy}
          initial={activity}
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            const ok = await run(() => itinerariesApi.updateActivity(activity._id, values), "Activity updated");
            if (ok) setEditing(false);
          }}
        />
      </li>
    );
  }

  return (
    <li className="border-l-2 border-[var(--ink)] pl-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold">
            {activity.startTime && (
              <span className="inline-flex items-center gap-1 text-[13px] font-normal text-[var(--muted)] tabular-nums">
                <ClockIcon className="h-3.5 w-3.5" />
                {activity.startTime}
              </span>
            )}
            <span className="break-words">{activity.title}</span>
          </p>
          {activity.location && <p className="mt-0.5 text-[13px] text-[var(--muted)]">{activity.location}</p>}
          {activity.description && <p className="mt-1.5 text-sm leading-snug text-[var(--ink)]/80">{activity.description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3 text-[13px]">
          {confirmDelete ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmDelete(false);
                  run(() => itinerariesApi.removeActivity(activity._id), "Activity deleted");
                }}
                className="font-semibold text-[var(--status-alert)] hover:underline underline-offset-4 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="font-semibold hover:underline underline-offset-4 cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                className="font-semibold text-[var(--status-alert)] hover:underline underline-offset-4 disabled:opacity-40 cursor-pointer"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      {/* Activity Photos with Lightbox */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {activity.images?.map((img, idx) => (
          <div
            key={img._id}
            className="group relative h-16 w-24 overflow-hidden rounded-none rounded-br-[12px] bg-[var(--panel-gray)] border border-[var(--rule)]"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="h-full w-full block cursor-zoom-in"
              aria-label={`View ${activity.title} photo ${idx + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- user uploads served by the backend */}
              <img
                src={img.url}
                alt={`${activity.title} highlight ${idx + 1}`}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </button>
            {confirmDeleteImageId === img._id ? (
              <div className="absolute inset-0 bg-black/75 flex items-center justify-center gap-1.5 px-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmDeleteImageId(null);
                    run(() => itinerariesApi.removeActivityImage(activity._id, img._id), "Photo deleted");
                  }}
                  className="rounded-full bg-[var(--status-alert)] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteImageId(null)}
                  className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDeleteImageId(img._id)}
                className="absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-full bg-white/95 text-[var(--ink)] shadow-xs group-hover:flex group-focus-within:flex cursor-pointer"
                aria-label="Delete photo"
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > 5 * 1024 * 1024) {
              run(() => Promise.reject(new Error("Photos must be 5 MB or smaller.")));
              return;
            }
            run(() => itinerariesApi.addActivityImage(activity._id, file), "Photo added");
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="inline-flex h-16 w-20 items-center justify-center border border-dashed border-[var(--rule)] text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)] disabled:opacity-40 cursor-pointer"
          aria-label="Add photo"
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      </div>

      <AnimatePresence>
        {lightboxIndex !== null && activity.images?.length > 0 && (
          <ActivityPhotoLightbox
            images={activity.images}
            title={activity.title}
            index={lightboxIndex}
            onChangeIndex={setLightboxIndex}
            onClose={() => setLightboxIndex(null)}
          />
        )}
      </AnimatePresence>
    </li>
  );
}

const emptySubscribe = () => () => {};

export function ActivityPhotoLightbox({
  images,
  title,
  index,
  onChangeIndex,
  onClose,
}: {
  images: ActivityImage[];
  title: string;
  index: number;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
}) {
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "ArrowRight" && images.length > 1) onChangeIndex((index + 1) % images.length);
    if (e.key === "ArrowLeft" && images.length > 1) onChangeIndex((index - 1 + images.length) % images.length);
  });

  useEffect(() => {
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => handleKey(e);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
    };
  }, [lenis]);

  const current = images[index] ?? images[0];
  if (!current || !isMounted) return null;

  return createPortal(
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      data-lenis-prevent
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 sm:p-8 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photo viewer`}
      onClick={onClose}
    >
      <m.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4 }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        className="relative max-w-4xl w-full flex flex-col items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between text-white text-sm">
          <span className="font-semibold truncate">{title}</span>
          <div className="flex items-center gap-3">
            {images.length > 1 && (
              <span className="text-xs text-white/75 tabular-nums">
                {index + 1} / {images.length}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close photo viewer"
              className="w-9 h-9 rounded-full border border-white/30 hover:border-white flex items-center justify-center text-white transition-[transform,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.94] cursor-pointer"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative w-full max-h-[75vh] flex items-center justify-center">
          <m.img
            key={current._id}
            src={current.url}
            alt={`${title} photo ${index + 1}`}
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="max-h-[75vh] w-auto max-w-full object-contain rounded-none rounded-br-[24px]"
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => onChangeIndex((index - 1 + images.length) % images.length)}
                aria-label="Previous photo"
                className="absolute left-2 sm:left-4 w-10 h-10 rounded-full bg-black/60 border border-white/30 hover:border-white text-white flex items-center justify-center transition-[transform,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.94] cursor-pointer"
              >
                <CaretLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeIndex((index + 1) % images.length)}
                aria-label="Next photo"
                className="absolute right-2 sm:right-4 w-10 h-10 rounded-full bg-black/60 border border-white/30 hover:border-white text-white flex items-center justify-center transition-[transform,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.94] cursor-pointer"
              >
                <CaretRightIcon className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </m.div>
    </m.div>,
    document.body
  );
}

function ActivityForm({
  initial,
  busy,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<Activity>;
  busy: boolean;
  onSubmit: (values: { title: string; startTime?: string; location?: string; description?: string }) => void;
  onCancel: () => void;
}) {
  const timeFieldId = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [startTime, setStartTime] = useState(initial?.startTime ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");

  return (
    <form
      className="mt-4 space-y-3 border border-[var(--ink)] bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          title: title.trim(),
          ...(startTime || initial ? { startTime } : {}),
          ...(location.trim() || initial ? { location: location.trim() } : {}),
          ...(description.trim() || initial ? { description: description.trim() } : {}),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
        <label className={labelClass}>
          Activity
          <input
            className={cn(inputClass, "mt-1.5 h-11")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="Visit the Egyptian Museum"
          />
        </label>
        <div>
          <label htmlFor={timeFieldId} className={labelClass}>
            Time
          </label>
          <div className="mt-1.5">
            <EditorialTimePicker
              id={timeFieldId}
              value={startTime}
              onChange={setStartTime}
              clearable
              placeholder="Optional time"
              ariaLabel="Activity time"
              disabled={busy}
            />
          </div>
        </div>
      </div>
      <label className={labelClass}>
        Location
        <input
          className={cn(inputClass, "mt-1.5 h-10")}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Tahrir Square"
        />
      </label>
      <label className={labelClass}>
        Notes
        <textarea
          className={cn(inputClass, "mt-1.5 h-20 py-2")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={cn(btnPrimary, "h-10 px-5")}>
          {busy ? (initial ? "Saving…" : "Adding…") : initial ? "Save" : "Add activity"}
        </button>
        <button type="button" onClick={onCancel} className={cn(btnOutline, "h-10")}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function BudgetForm({
  busy,
  initial,
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  initial?: { category: BudgetCategory; amount: number; currency: string; note?: string };
  onSubmit: (values: { category: BudgetCategory; amount: number; currency: string; note?: string }) => void;
  onCancel: () => void;
}) {
  const { currency: activeCurrency } = useCurrency();
  const [category, setCategory] = useState<BudgetCategory>(initial?.category ?? "food");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? activeCurrency ?? "EGP");
  const [note, setNote] = useState(initial?.note ?? "");

  const categoryOptions = useMemo(
    () => BUDGET_CATEGORIES.map((c) => ({ value: c, label: BUDGET_CATEGORY_LABELS[c] })),
    []
  );

  return (
    <form
      className="mt-4 space-y-3 border border-[var(--ink)] bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          category,
          amount: Number(amount),
          currency: currency.trim().toUpperCase(),
          ...(note.trim() || initial ? { note: note.trim() } : {}),
        });
      }}
    >
      <div>
        <span className={labelClass}>Category</span>
        <div className="mt-1.5">
          <HotelSelectDropdown
            ariaLabel="Select budget category"
            value={category}
            options={categoryOptions}
            onChange={(val) => setCategory(val as BudgetCategory)}
          />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_100px] gap-2">
        <div>
          <span className={labelClass}>Amount</span>
          <div className="mt-1.5">
            <EditorialNumberInput
              controls="none"
              allowDecimal
              min={0}
              step={1}
              shiftStep={50}
              value={amount}
              onChange={setAmount}
              placeholder="0.00"
              ariaLabel="Budget item amount"
              required
            />
          </div>
        </div>
        <CurrencyInput value={currency} onChange={setCurrency} />
      </div>
      <label className={labelClass}>
        Note
        <input
          className={cn(inputClass, "mt-1.5 h-10")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional"
        />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={cn(btnPrimary, "h-10 px-5")}>
          {busy ? (initial ? "Saving…" : "Adding…") : initial ? "Save" : "Add cost"}
        </button>
        <button type="button" onClick={onCancel} className={cn(btnOutline, "h-10")}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Custom Voya currency selector: common codes first, then every code supported by the backend. */
export function CurrencyInput({
  value,
  onChange,
  label = "Currency",
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  const currencies = useCurrencies();
  const options = useMemo(() => {
    const { common, others } = orderCurrencies(currencies, value);
    return [
      ...common.map((c) => ({ value: c, label: c, sublabel: "Popular" })),
      ...others.map((c) => ({ value: c, label: c })),
    ];
  }, [currencies, value]);

  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="mt-1.5">
        <HotelSelectDropdown
          ariaLabel={`Select ${label.toLowerCase()}`}
          value={value}
          options={options}
          onChange={onChange}
        />
      </div>
    </div>
  );
}
