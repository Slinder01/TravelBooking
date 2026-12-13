"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import { PlusIcon } from "@/components/ui/icons";
import { CountryPicker } from "./country-picker";
import { itinerariesApi } from "@/lib/itineraries-api";
import { toDateInputValue } from "@/lib/itinerary-format";
import { btnOutline, btnPrimary, inputClass, labelClass, Notice } from "./itinerary-ui";

export function CreateItineraryForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [countries, setCountries] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(() => toDateInputValue(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!countries.length) {
      setError("Please select a destination country.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await itinerariesApi.create({
        title: title.trim(),
        countries,
        startDate,
      });
      toast.success("Itinerary created", { description: "Add your first day to start planning." });
      router.push(`/itineraries/${created._id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the itinerary.");
      setBusy(false);
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!open ? (
        <m.button
          key="new-itinerary-btn"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          type="button"
          onClick={() => setOpen(true)}
          className={btnPrimary}
        >
          <PlusIcon className="h-4 w-4" /> New itinerary
        </m.button>
      ) : (
        <m.form
          key="new-itinerary-form"
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          onSubmit={submit}
          className="w-full border border-[var(--ink)] bg-white rounded-none rounded-br-[25px] p-6 sm:w-[420px] shadow-[0_14px_36px_rgba(32,33,33,0.06)]"
        >
          <p className="text-[22px] font-bold tracking-[-0.01em]">Plan a new trip</p>
          <div className="mt-5 space-y-4">
            <label className={labelClass}>
              Title
              <input
                className={`${inputClass} mt-2`}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={100}
                placeholder="A week along the Nile"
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
                  placeholder="Choose start date"
                />
              </div>
            </div>
          </div>

          {error && <Notice tone="error" className="mt-4">{error}</Notice>}

          <div className="mt-6 flex gap-3">
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? "Creating…" : "Create itinerary"}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={busy} className={btnOutline}>
              Cancel
            </button>
          </div>
        </m.form>
      )}
    </AnimatePresence>
  );
}
