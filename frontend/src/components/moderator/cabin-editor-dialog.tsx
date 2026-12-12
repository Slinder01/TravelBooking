"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BackendCabinClass, CabinInventory, CreateCabinInput, FlightDetail } from "@/types/flights";
import { addFlightCabin, updateFlightCabin } from "@/lib/moderator-airline-api";
import { CABIN_LABELS, toBackendCabinClass } from "@/lib/flights";
import { useDialogLenisLock } from "@/lib/use-dialog-lenis-lock";
import { PlusIcon } from "@/components/ui/icons";

interface CabinEditorDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  flight: FlightDetail | null;
  onFlightUpdated: (flight: FlightDetail) => void;
  onClose: () => void;
}

const ALL_CABINS: BackendCabinClass[] = ["Economy", "Premium Economy", "Business", "First"];

function CabinRowEditor({
  flightId,
  cabin,
  onUpdated,
}: { flightId: string; cabin: CabinInventory; onUpdated: (f: FlightDetail) => void }) {
  const [seats, setSeats] = useState(() => cabin.seatCount);
  const [price, setPrice] = useState(() => cabin.price);
  const [bags, setBags] = useState(() => cabin.freeBaggageBags ?? 1);
  const [kg, setKg] = useState(() => cabin.baggageAllowanceKg || 23);
  const [isSaving, setIsSaving] = useState(false);

  const minSeats = Math.max(1, (cabin.bookedSeats || 0) + (cabin.heldSeats || 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (seats < minSeats) {
      toast.error(`Seat count cannot be lower than ${minSeats} (booked + held seats)`);
      return;
    }
    setIsSaving(true);
    const backendClass = toBackendCabinClass(cabin.cabinClass);
    const res = await updateFlightCabin(flightId, backendClass, {
      seatCount: Number(seats),
      price: Number(price),
      freeBaggageBags: Number(bags),
      baggageMaxWeightKg: Number(kg),
    });
    setIsSaving(false);
    if (res.success && res.flight) {
      toast.success(`${CABIN_LABELS[cabin.cabinClass] || cabin.cabinClass} cabin updated`);
      onUpdated(res.flight);
    } else {
      toast.error(res.error || "Failed to update cabin");
    }
  };

  return (
    <form onSubmit={handleSave} className="p-4 bg-[var(--panel-gray)] border border-[var(--rule)] space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[var(--ink)]">{CABIN_LABELS[cabin.cabinClass] || cabin.cabinClass}</span>
          <span className="text-[11px] text-[var(--muted)]">({cabin.availableSeats} of {cabin.seatCount} seats available)</span>
        </div>
        <span className="text-[10px] font-semibold text-[var(--muted)]">Reserved/Held: {(cabin.bookedSeats || 0) + (cabin.heldSeats || 0)}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Seats (Min: {minSeats})
          <input type="number" min={minSeats} max={600} required value={seats} onChange={(e) => setSeats(Number(e.target.value) || minSeats)} aria-label="Seat count" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Price (USD)
          <input type="number" min={1} max={25000} required value={price} onChange={(e) => setPrice(Number(e.target.value) || 1)} aria-label="Cabin price" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Free Bags
          <input type="number" min={0} max={5} required value={bags} onChange={(e) => setBags(Number(e.target.value) || 0)} aria-label="Free baggage bags" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Max Kg/Bag
          <input type="number" min={1} max={50} required value={kg} onChange={(e) => setKg(Number(e.target.value) || 1)} aria-label="Max baggage weight kg" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
      </div>
      <div className="flex justify-end pt-1">
        <button type="submit" disabled={isSaving} className="px-4 py-1.5 bg-[var(--ink)] text-white text-[11px] font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
          {isSaving ? "Saving..." : "Update Tier"}
        </button>
      </div>
    </form>
  );
}

function AddCabinTierForm({
  flightId,
  missingCabins,
  onAdded,
}: { flightId: string; missingCabins: BackendCabinClass[]; onAdded: (f: FlightDetail) => void }) {
  const [selectedClass, setSelectedClass] = useState<BackendCabinClass>(missingCabins[0] || "Premium Economy");
  const [seats, setSeats] = useState(30);
  const [price, setPrice] = useState(500);
  const [bags, setBags] = useState(2);
  const [kg, setKg] = useState(23);
  const [isAdding, setIsAdding] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    const newCabin: CreateCabinInput = {
      cabinClass: selectedClass,
      seatCount: Number(seats),
      price: Number(price),
      freeBaggageBags: Number(bags),
      baggageMaxWeightKg: Number(kg),
    };
    const res = await addFlightCabin(flightId, newCabin);
    setIsAdding(false);
    if (res.success && res.flight) {
      toast.success(`${selectedClass} tier added`);
      onAdded(res.flight);
    } else {
      toast.error(res.error || "Failed to add cabin tier");
    }
  };

  return (
    <form onSubmit={handleAdd} className="p-4 bg-[var(--panel-gray)] border border-[var(--rule)] space-y-3">
      <div className="flex items-center gap-1.5">
        <PlusIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
        <h4 className="text-xs font-bold text-[var(--ink)]">Add Missing Cabin Tier</h4>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Cabin
          <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value as BackendCabinClass)} aria-label="Select cabin tier" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)]">
            {missingCabins.map((c) => (<option key={c} value={c}>{c}</option>))}
          </select>
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Seats
          <input type="number" min={1} max={600} required value={seats} onChange={(e) => setSeats(Number(e.target.value) || 1)} aria-label="Seat count" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Price (USD)
          <input type="number" min={1} max={25000} required value={price} onChange={(e) => setPrice(Number(e.target.value) || 1)} aria-label="Price in USD" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Free Bags
          <input type="number" min={0} max={5} required value={bags} onChange={(e) => setBags(Number(e.target.value) || 0)} aria-label="Free baggage count" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
        <label className="block text-[11px] font-bold text-[var(--muted)]">
          Max Kg
          <input type="number" min={1} max={50} required value={kg} onChange={(e) => setKg(Number(e.target.value) || 1)} aria-label="Max weight in kg" className="mt-1 w-full h-8 px-2 text-xs bg-white border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] tabular-nums" />
        </label>
      </div>
      <div className="flex justify-end pt-1">
        <button type="submit" disabled={isAdding} className="px-4 py-1.5 bg-[var(--ink)] text-white text-[11px] font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
          {isAdding ? "Adding Tier..." : "Add Tier"}
        </button>
      </div>
    </form>
  );
}

export function CabinEditorDialog({
  dialogRef,
  flight,
  onFlightUpdated,
  onClose,
}: CabinEditorDialogProps) {
  useDialogLenisLock(dialogRef);
  const existingCabins = new Set<string>(
    flight ? flight.cabins.map((c) => toBackendCabinClass(c.cabinClass)) : []
  );
  const missingCabins = ALL_CABINS.filter((c) => !existingCabins.has(c));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cabin-editor-title"
      data-lenis-prevent
      className="backdrop:bg-black/60 p-0 border border-[var(--ink)] rounded-none rounded-br-[25px] bg-white max-w-2xl w-full m-auto max-h-[90vh] overflow-y-auto"
    >
      {flight && (
        <div className="p-6 sm:p-8 space-y-6">
          <div className="border-b border-[var(--rule)] pb-4 flex items-center justify-between">
            <div>
              <h2 id="cabin-editor-title" className="text-base font-bold text-[var(--ink)]">Manage Cabins — {flight.flightNumber}</h2>
              <p className="text-xs text-[var(--muted)]">{flight.departureAirportIata} → {flight.arrivalAirportIata} · {flight.departureDateLocal}</p>
            </div>
            <button type="button" onClick={onClose} className="px-3 py-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)]">Close</button>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-bold text-[var(--ink)]">Active Cabin Tiers</h3>
            {flight.cabins.map((cabin) => (
              <CabinRowEditor key={`${flight._id}-${cabin.cabinClass}`} flightId={flight._id} cabin={cabin} onUpdated={onFlightUpdated} />
            ))}
          </div>

          {missingCabins.length > 0 && (
            <div className="pt-2 border-t border-[var(--rule)]">
              <AddCabinTierForm
                key={`${flight._id}-${missingCabins.join(",")}`}
                flightId={flight._id}
                missingCabins={missingCabins}
                onAdded={onFlightUpdated}
              />
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
