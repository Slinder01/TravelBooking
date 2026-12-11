"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PlusIcon } from "@/components/ui/icons";
import { itinerariesApi } from "@/lib/itineraries-api";
import { toDateInputValue } from "@/lib/itinerary-format";
import { btnOutline, btnPrimary, inputClass, labelClass, Notice } from "./itinerary-ui";

export function CreateItineraryForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [country, setCountry] = useState("");
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await itinerariesApi.create({ title: title.trim(), country: country.trim(), startDate });
      toast.success("Itinerary created", { description: "Add your first day to start planning." });
      router.push(`/itineraries/${created._id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the itinerary.");
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={btnPrimary}>
        <PlusIcon className="h-4 w-4" /> New itinerary
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="w-full border border-[var(--ink)] p-5 sm:w-[420px]">
      <p className="text-[22px] font-bold tracking-[-0.01em]">Plan a new trip</p>
      <div className="mt-5 space-y-4">
        <label className={labelClass}>
          Title
          <input className={`${inputClass} mt-2`} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="A week along the Nile" />
        </label>
        <label className={labelClass}>
          Country
          <input className={`${inputClass} mt-2`} value={country} onChange={(e) => setCountry(e.target.value)} required placeholder="Egypt" />
        </label>
        <label className={labelClass}>
          Start date
          <input type="date" className={`${inputClass} mt-2 tabular-nums`} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </label>
      </div>
      {error && <Notice tone="error" className="mt-4">{error}</Notice>}
      <div className="mt-6 flex gap-3">
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? "Creating…" : "Create itinerary"}</button>
        <button type="button" onClick={() => setOpen(false)} disabled={busy} className={btnOutline}>Cancel</button>
      </div>
    </form>
  );
}
