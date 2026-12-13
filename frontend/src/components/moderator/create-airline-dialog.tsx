"use client";

import { useImperativeHandle, useState } from "react";
import { toast } from "sonner";
import { EditorialModal } from "@/components/ui/micro-interactions";
import { AirlineRecord } from "@/types/flights";
import { createAirline } from "@/lib/moderator-airline-api";

interface CreateAirlineDialogProps {
  dialogRef?: React.RefObject<HTMLDialogElement | null>;
  isOpen?: boolean;
  onAirlineCreated: (airline: AirlineRecord) => void;
  onClose: () => void;
}

export function CreateAirlineDialog({
  dialogRef,
  isOpen: controlledIsOpen,
  onAirlineCreated,
  onClose,
}: CreateAirlineDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [name, setName] = useState("");
  const [iataCode, setIataCode] = useState("");
  const [country, setCountry] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useImperativeHandle(
    dialogRef,
    () =>
      ({
        showModal: () => setInternalOpen(true),
        close: () => setInternalOpen(false),
      }) as unknown as HTMLDialogElement,
    []
  );

  const modalOpen = controlledIsOpen ?? internalOpen;

  const handleClose = () => {
    setInternalOpen(false);
    onClose();
  };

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
      handleClose();
    } else {
      toast.error(res.error || "Failed to create airline");
    }
  };

  return (
    <EditorialModal
      isOpen={modalOpen}
      title="Create New Airline"
      subtitle="Register a new commercial carrier on the Voya platform."
      maxWidthClass="max-w-md"
      busy={isSubmitting}
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="modal-airline-name" className="block text-xs font-semibold text-[var(--muted)] mb-1">Airline Name</label>
          <input id="modal-airline-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lufthansa" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
        </div>
        <div>
          <label htmlFor="modal-airline-iata" className="block text-xs font-semibold text-[var(--muted)] mb-1">IATA Code (2-3 chars)</label>
          <input id="modal-airline-iata" type="text" required maxLength={3} value={iataCode} onChange={(e) => setIataCode(e.target.value.toUpperCase())} placeholder="LH" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-bold text-[var(--ink)]" />
        </div>
        <div>
          <label htmlFor="modal-airline-country" className="block text-xs font-semibold text-[var(--muted)] mb-1">Country</label>
          <input id="modal-airline-country" type="text" required value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Germany" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
        </div>
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--rule)]">
          <button type="button" disabled={isSubmitting} onClick={handleClose} className="px-4 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={isSubmitting} className="px-6 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50 cursor-pointer">
            {isSubmitting ? "Creating..." : "Create Airline"}
          </button>
        </div>
      </form>
    </EditorialModal>
  );
}
