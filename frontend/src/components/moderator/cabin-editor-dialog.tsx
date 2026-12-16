"use client";

import { useImperativeHandle, useState } from "react";
import { toast } from "sonner";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { BackendCabinClass, CabinInventory, CreateCabinInput, FlightDetail } from "@/types/flights";
import { addFlightCabin, updateFlightCabin } from "@/lib/moderator-airline-api";
import { CABIN_LABELS, toBackendCabinClass } from "@/lib/flights";
import { EditorialNumberInput } from "@/components/ui/editorial-number-input";
import { EditorialModal } from "@/components/ui/micro-interactions";
import { PlusIcon } from "@/components/ui/icons";

interface CabinEditorDialogProps {
  dialogRef?: React.RefObject<HTMLDialogElement | null>;
  isOpen?: boolean;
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
  const [seats, setSeats] = useState(() => String(cabin.seatCount));
  const [price, setPrice] = useState(() => String(cabin.price));
  const [bags, setBags] = useState(() => String(cabin.freeBaggageBags ?? 1));
  const [kg, setKg] = useState(() => String(cabin.baggageAllowanceKg || 23));
  const [isSaving, setIsSaving] = useState(false);

  const minSeats = Math.max(1, (cabin.bookedSeats || 0) + (cabin.heldSeats || 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSeats = Number(seats);
    const parsedPrice = Number(price);
    const parsedBags = Number(bags);
    const parsedKg = Number(kg);
    if (!Number.isInteger(parsedSeats) || parsedSeats < minSeats) {
      toast.error(`Seat count cannot be lower than ${minSeats} (booked + held seats)`);
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
      toast.error("Cabin price must be at least 1 EGP");
      return;
    }
    if (!Number.isInteger(parsedBags) || parsedBags < 0) {
      toast.error("Free baggage count must be 0 or more");
      return;
    }
    if (!Number.isFinite(parsedKg) || parsedKg < 1) {
      toast.error("Max weight per bag must be at least 1 kg");
      return;
    }
    setIsSaving(true);
    try {
      const backendClass = toBackendCabinClass(cabin.cabinClass);
      const res = await updateFlightCabin(flightId, backendClass, {
        seatCount: parsedSeats,
        price: parsedPrice,
        freeBaggageBags: parsedBags,
        baggageMaxWeightKg: parsedKg,
      });
      if (res.success && res.flight) {
        toast.success(`${CABIN_LABELS[cabin.cabinClass] || cabin.cabinClass} cabin updated`);
        onUpdated(res.flight);
      } else {
        toast.error(res.error || "Failed to update cabin");
      }
    } finally {
      setIsSaving(false);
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
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Seats (Min: {minSeats})
          </span>
          <EditorialNumberInput
            size="sm"
            controls="stepper"
            min={minSeats}
            max={600}
            step={1}
            shiftStep={10}
            required
            value={seats}
            onChange={setSeats}
            ariaLabel="Seat count"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Price (EGP)
          </span>
          <EditorialNumberInput
            size="sm"
            controls="none"
            prefix="EGP"
            min={1}
            max={25000}
            step={10}
            shiftStep={100}
            required
            value={price}
            onChange={setPrice}
            ariaLabel="Cabin price"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Free Bags
          </span>
          <EditorialNumberInput
            size="sm"
            controls="stepper"
            min={0}
            max={5}
            step={1}
            required
            value={bags}
            onChange={setBags}
            ariaLabel="Free baggage bags"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Max Kg/Bag
          </span>
          <EditorialNumberInput
            size="sm"
            controls="stepper"
            suffix="kg"
            min={1}
            max={50}
            step={1}
            required
            value={kg}
            onChange={setKg}
            ariaLabel="Max baggage weight kg"
          />
        </div>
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
  const [seats, setSeats] = useState("30");
  const [price, setPrice] = useState("500");
  const [bags, setBags] = useState("2");
  const [kg, setKg] = useState("23");
  const [isAdding, setIsAdding] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSeats = Number(seats);
    const parsedPrice = Number(price);
    const parsedBags = Number(bags);
    const parsedKg = Number(kg);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      toast.error("Seat count must be at least 1");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
      toast.error("Cabin price must be at least 1 EGP");
      return;
    }
    if (!Number.isInteger(parsedBags) || parsedBags < 0) {
      toast.error("Free baggage count must be 0 or more");
      return;
    }
    if (!Number.isFinite(parsedKg) || parsedKg < 1) {
      toast.error("Max weight per bag must be at least 1 kg");
      return;
    }
    setIsAdding(true);
    try {
      const newCabin: CreateCabinInput = {
        cabinClass: selectedClass,
        seatCount: parsedSeats,
        price: parsedPrice,
        freeBaggageBags: parsedBags,
        baggageMaxWeightKg: parsedKg,
      };
      const res = await addFlightCabin(flightId, newCabin);
      if (res.success && res.flight) {
        toast.success(`${selectedClass} tier added`);
        onAdded(res.flight);
      } else {
        toast.error(res.error || "Failed to add cabin tier");
      }
    } finally {
      setIsAdding(false);
    }
  };

  const cabinOptions: VoyaSelectOption[] = missingCabins.map((c) => ({
    value: c,
    label: c,
  }));

  return (
    <form onSubmit={handleAdd} className="p-4 bg-[var(--panel-gray)] border border-[var(--rule)] space-y-3">
      <div className="flex items-center gap-1.5">
        <PlusIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
        <h4 className="text-xs font-bold text-[var(--ink)]">Add Missing Cabin Tier</h4>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
        <div className="col-span-2 sm:col-span-1">
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Cabin
          </span>
          <HotelSelectDropdown
            ariaLabel="Select cabin tier"
            value={selectedClass}
            options={cabinOptions}
            onChange={(val) => setSelectedClass(val as BackendCabinClass)}
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Seats
          </span>
          <EditorialNumberInput
            controls="stepper"
            min={1}
            max={600}
            step={1}
            shiftStep={10}
            required
            value={seats}
            onChange={setSeats}
            ariaLabel="Seat count"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Price (EGP)
          </span>
          <EditorialNumberInput
            controls="none"
            prefix="EGP"
            min={1}
            max={25000}
            step={10}
            shiftStep={100}
            required
            value={price}
            onChange={setPrice}
            ariaLabel="Price in EGP"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Free Bags
          </span>
          <EditorialNumberInput
            controls="stepper"
            min={0}
            max={5}
            step={1}
            required
            value={bags}
            onChange={setBags}
            ariaLabel="Free baggage count"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">
            Max Kg
          </span>
          <EditorialNumberInput
            controls="stepper"
            suffix="kg"
            min={1}
            max={50}
            step={1}
            required
            value={kg}
            onChange={setKg}
            ariaLabel="Max weight in kg"
          />
        </div>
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
  isOpen: controlledIsOpen,
  flight,
  onFlightUpdated,
  onClose,
}: CabinEditorDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);

  useImperativeHandle(
    dialogRef,
    () =>
      ({
        showModal: () => setInternalOpen(true),
        close: () => setInternalOpen(false),
      }) as unknown as HTMLDialogElement,
    []
  );

  const modalOpen = (controlledIsOpen ?? internalOpen) && Boolean(flight);

  const handleClose = () => {
    setInternalOpen(false);
    onClose();
  };

  const existingCabins = new Set<string>(
    flight ? flight.cabins.map((c) => toBackendCabinClass(c.cabinClass)) : []
  );
  const missingCabins = ALL_CABINS.filter((c) => !existingCabins.has(c));

  return (
    <EditorialModal
      isOpen={modalOpen}
      title={flight ? `Manage Cabins — ${flight.flightNumber}` : "Manage Cabins"}
      subtitle={
        flight
          ? `${flight.departureAirportIata} → ${flight.arrivalAirportIata} · ${flight.departureDateLocal}`
          : undefined
      }
      maxWidthClass="max-w-2xl"
      onClose={handleClose}
    >
      {flight && (
        <div className="space-y-6">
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
    </EditorialModal>
  );
}
