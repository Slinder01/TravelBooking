"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AirlineRecord } from "@/types/flights";
import { createAirline } from "@/lib/moderator-airline-api";
import { useDialogLenisLock } from "@/lib/use-dialog-lenis-lock";

interface CreateAirlineDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  onAirlineCreated: (airline: AirlineRecord) => void;
  onClose: () => void;
}

export function CreateAirlineDialog({
  dialogRef,
  onAirlineCreated,
  onClose,
}: CreateAirlineDialogProps) {
  useDialogLenisLock(dialogRef);
  const [name, setName] = useState("");
  const [iataCode, setIataCode] = useState("");
  const [country, setCountry] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await createAirline({
      name: name.trim(),
      iataCode: iataCode.trim().toUpperCase(),
      country: country.trim(),
    });
    setIsSubmitting(false);
    if (res.success && res.airline) {
      toast.success(`Airline ${res.airline.name} created`);
      onAirlineCreated(res.airline);
      setName("");
      setIataCode("");
      setCountry("");
      onClose();
    } else {
      toast.error(res.error || "Failed to create airline");
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="create-airline-title"
      data-lenis-prevent
      className="backdrop:bg-black/60 p-0 border border-[var(--ink)] rounded-none rounded-br-[25px] bg-white max-w-md w-full m-auto"
    >
      <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
        <h2 id="create-airline-title" className="text-base font-bold text-[var(--ink)]">Create New Airline</h2>
        <p className="text-xs text-[var(--muted)]">Register a new commercial carrier on the Voya platform.</p>
        <div>
          <label htmlFor="modal-airline-name" className="block text-xs font-semibold text-[var(--muted)] mb-1">Airline Name</label>
          <input id="modal-airline-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lufthansa" className="w-full h-10 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
        </div>
        <div>
          <label htmlFor="modal-airline-iata" className="block text-xs font-semibold text-[var(--muted)] mb-1">IATA Code (2-3 chars)</label>
          <input id="modal-airline-iata" type="text" required maxLength={3} value={iataCode} onChange={(e) => setIataCode(e.target.value.toUpperCase())} placeholder="LH" className="w-full h-10 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-bold text-[var(--ink)]" />
        </div>
        <div>
          <label htmlFor="modal-airline-country" className="block text-xs font-semibold text-[var(--muted)] mb-1">Country</label>
          <input id="modal-airline-country" type="text" required value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Germany" className="w-full h-10 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--rule)]">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors">Cancel</button>
          <button type="submit" disabled={isSubmitting} className="px-6 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
            {isSubmitting ? "Creating..." : "Create Airline"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
