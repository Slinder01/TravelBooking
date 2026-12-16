"use client";

import { useImperativeHandle, useRef, useState } from "react";
import { toast } from "sonner";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { EditorialNumberInput } from "@/components/ui/editorial-number-input";
import { EditorialDateTimePicker } from "@/components/ui/editorial-time-picker";
import { EditorialModal } from "@/components/ui/micro-interactions";
import { Airport, BackendCabinClass, CreateCabinInput, FlightDetail } from "@/types/flights";
import { createFlight } from "@/lib/moderator-airline-api";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";

interface ScheduleFlightDialogProps {
  dialogRef?: React.RefObject<HTMLDialogElement | null>;
  isOpen?: boolean;
  airlineId: string;
  airports: Airport[];
  onFlightCreated: (flight: FlightDetail) => void;
  onClose: () => void;
}

const CABIN_OPTIONS: BackendCabinClass[] = ["Economy", "Premium Economy", "Business", "First"];

interface DraftCabinRow {
  rowId: string;
  cabinClass: BackendCabinClass;
  seatCount: string;
  price: string;
  freeBaggageBags: string;
  baggageMaxWeightKg: string;
}

const DEFAULT_CABIN: Omit<DraftCabinRow, "rowId"> = {
  cabinClass: "Economy",
  seatCount: "150",
  price: "250",
  freeBaggageBags: "1",
  baggageMaxWeightKg: "23",
};

function normalizeLocalTime(val: string): string {
  if (val.length === 16) return `${val}:00`;
  return val;
}

export function ScheduleFlightDialog({
  dialogRef,
  isOpen: controlledIsOpen,
  airlineId,
  airports,
  onFlightCreated,
  onClose,
}: ScheduleFlightDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [flightNumber, setFlightNumber] = useState("");
  const [depIata, setDepIata] = useState(airports[0]?.iataCode || "CAI");
  const [arrIata, setArrIata] = useState(airports[1]?.iataCode || "DXB");
  const [depTime, setDepTime] = useState("");
  const [arrTime, setArrTime] = useState("");
  const nextRowIdRef = useRef(1);
  const [cabins, setCabins] = useState<DraftCabinRow[]>([
    { ...DEFAULT_CABIN, rowId: "cabin-row-0" },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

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

  const airportOptions: VoyaSelectOption[] = airports.map((a) => ({
    value: a.iataCode,
    label: `${a.iataCode} — ${a.city}`,
    sublabel: a.name,
  }));

  const cabinSelectOptions: VoyaSelectOption[] = CABIN_OPTIONS.map((opt) => ({
    value: opt,
    label: opt,
  }));

  const handleAddCabin = () => {
    if (cabins.length >= 4) return;
    const existingClasses = new Set(cabins.map((c) => c.cabinClass));
    const nextClass = CABIN_OPTIONS.find((opt) => !existingClasses.has(opt)) || "Premium Economy";
    const rowId = `cabin-row-${nextRowIdRef.current++}`;
    setCabins((prev) => [
      ...prev,
      {
        rowId,
        cabinClass: nextClass,
        seatCount: nextClass === "Business" ? "24" : nextClass === "First" ? "8" : "40",
        price: nextClass === "Business" ? "800" : nextClass === "First" ? "1800" : "450",
        freeBaggageBags: nextClass === "Economy" ? "1" : "2",
        baggageMaxWeightKg: nextClass === "Economy" ? "23" : "32",
      },
    ]);
  };

  const handleRemoveCabin = (idx: number) => {
    if (cabins.length <= 1) return;
    setCabins((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateCabin = (idx: number, patch: Partial<Omit<DraftCabinRow, "rowId">>) => {
    setCabins((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (depIata === arrIata) {
      setFormError("Departure and arrival airports must be different");
      return;
    }

    if (!depTime || !arrTime) {
      setFormError("Please select both departure and arrival date and time");
      return;
    }

    const normDep = normalizeLocalTime(depTime);
    const normArr = normalizeLocalTime(arrTime);

    const seenCabins = new Set<string>();
    const cabinPayload: CreateCabinInput[] = [];
    for (const c of cabins) {
      if (seenCabins.has(c.cabinClass)) {
        setFormError(`Duplicate cabin class '${c.cabinClass}'. Each cabin can only be defined once.`);
        return;
      }
      seenCabins.add(c.cabinClass);
      const seatCount = Number(c.seatCount);
      const price = Number(c.price);
      const freeBaggageBags = Number(c.freeBaggageBags);
      const baggageMaxWeightKg = Number(c.baggageMaxWeightKg);
      if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 600) {
        setFormError(`${c.cabinClass}: Seat count must be a whole number between 1 and 600.`);
        return;
      }
      if (!Number.isFinite(price) || price < 1) {
        setFormError(`${c.cabinClass}: Price must be at least 1 EGP.`);
        return;
      }
      if (!Number.isInteger(freeBaggageBags) || freeBaggageBags < 0) {
        setFormError(`${c.cabinClass}: Free baggage count must be 0 or more.`);
        return;
      }
      if (!Number.isFinite(baggageMaxWeightKg) || baggageMaxWeightKg < 1) {
        setFormError(`${c.cabinClass}: Max weight per bag must be at least 1 kg.`);
        return;
      }
      cabinPayload.push({
        cabinClass: c.cabinClass,
        seatCount,
        price,
        freeBaggageBags,
        baggageMaxWeightKg,
      });
    }

    setIsSubmitting(true);
    try {
      const res = await createFlight({
        flightNumber: flightNumber.trim().toUpperCase(),
        airlineId,
        departureAirportIata: depIata,
        arrivalAirportIata: arrIata,
        departureTimeLocal: normDep,
        arrivalTimeLocal: normArr,
        cabins: cabinPayload,
      });

      if (res.success && res.flight) {
        toast.success(`Flight ${res.flight.flightNumber} scheduled successfully`);
        onFlightCreated(res.flight);
        setFlightNumber("");
        setDepTime("");
        setArrTime("");
        setCabins([{ ...DEFAULT_CABIN, rowId: `cabin-row-${nextRowIdRef.current++}` }]);
        handleClose();
      } else {
        setFormError(res.error || "Failed to schedule flight");
        toast.error(res.error || "Failed to schedule flight");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <EditorialModal
      isOpen={modalOpen}
      title="Schedule Commercial Flight"
      subtitle="Create a new scheduled service with local timetables and cabin capacities."
      maxWidthClass="max-w-2xl"
      busy={isSubmitting}
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {formError && (
          <div className="p-3 bg-[var(--status-alert-bg)] border border-[var(--status-alert)] text-[var(--status-alert)] text-xs rounded-none font-medium">
            {formError}
          </div>
        )}

        {/* Basic Route & Times */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sched-num" className="block text-xs font-semibold text-[var(--muted)] mb-1">Flight Number</label>
            <input id="sched-num" type="text" required value={flightNumber} onChange={(e) => setFlightNumber(e.target.value.toUpperCase())} placeholder="e.g. MS777" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-bold text-[var(--ink)]" />
          </div>
          <div>
            <span className="block text-xs font-semibold text-[var(--muted)] mb-1">Departure Airport</span>
            <HotelSelectDropdown
              ariaLabel="Departure Airport"
              value={depIata}
              options={airportOptions}
              onChange={setDepIata}
              placeholder="Select departure"
            />
          </div>
          <div>
            <span className="block text-xs font-semibold text-[var(--muted)] mb-1">Arrival Airport</span>
            <HotelSelectDropdown
              ariaLabel="Arrival Airport"
              value={arrIata}
              options={airportOptions}
              onChange={setArrIata}
              placeholder="Select arrival"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sched-dep-time" className="block text-xs font-semibold text-[var(--muted)] mb-1">Local Departure Date &amp; Time</label>
            <EditorialDateTimePicker
              id="sched-dep-time"
              label="Local Departure Date & Time"
              value={depTime}
              onChange={setDepTime}
              disabled={isSubmitting}
            />
          </div>
          <div>
            <label htmlFor="sched-arr-time" className="block text-xs font-semibold text-[var(--muted)] mb-1">Local Arrival Date &amp; Time</label>
            <EditorialDateTimePicker
              id="sched-arr-time"
              label="Local Arrival Date & Time"
              value={arrTime}
              onChange={setArrTime}
              disabled={isSubmitting}
            />
          </div>
        </div>

        {/* Cabin Capacities & Fares */}
        <div className="space-y-3 pt-2 border-t border-[var(--rule)]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[var(--ink)]">Cabin Inventory &amp; Pricing</h3>
            {cabins.length < 4 && (
              <button type="button" onClick={handleAddCabin} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink)] hover:underline cursor-pointer">
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Add Cabin Tier</span>
              </button>
            )}
          </div>
          <div className="space-y-3">
            {cabins.map((c, idx) => (
              <div key={c.rowId} className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 bg-[var(--panel-gray)] border border-[var(--rule)] items-end">
                <div className="col-span-2 sm:col-span-2">
                  <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">Tier</span>
                  <HotelSelectDropdown
                    ariaLabel="Cabin Tier"
                    value={c.cabinClass}
                    options={cabinSelectOptions}
                    onChange={(val) => handleUpdateCabin(idx, { cabinClass: val as BackendCabinClass })}
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">Seats</span>
                  <EditorialNumberInput
                    controls="stepper"
                    min={1}
                    max={600}
                    step={1}
                    shiftStep={10}
                    required
                    value={c.seatCount}
                    onChange={(val) => handleUpdateCabin(idx, { seatCount: val })}
                    ariaLabel="Seat Count"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">Price (EGP)</span>
                  <EditorialNumberInput
                    controls="none"
                    prefix="EGP"
                    min={1}
                    max={25000}
                    step={10}
                    shiftStep={100}
                    required
                    value={c.price}
                    onChange={(val) => handleUpdateCabin(idx, { price: val })}
                    ariaLabel="Price in EGP"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">Bags</span>
                  <EditorialNumberInput
                    controls="stepper"
                    min={0}
                    max={5}
                    step={1}
                    required
                    value={c.freeBaggageBags}
                    onChange={(val) => handleUpdateCabin(idx, { freeBaggageBags: val })}
                    ariaLabel="Free Baggage Bags"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <span className="block text-[11px] font-bold text-[var(--muted)] mb-1">Kg/Bag</span>
                    <EditorialNumberInput
                      controls="stepper"
                      suffix="kg"
                      min={1}
                      max={50}
                      step={1}
                      required
                      value={c.baggageMaxWeightKg}
                      onChange={(val) => handleUpdateCabin(idx, { baggageMaxWeightKg: val })}
                      ariaLabel="Baggage Max Weight Kg"
                    />
                  </div>
                  {cabins.length > 1 && (
                    <button type="button" onClick={() => handleRemoveCabin(idx)} aria-label="Remove cabin tier" className="h-11 px-2 text-[var(--status-alert)] hover:opacity-80 cursor-pointer" title="Remove cabin">
                      <CloseIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--rule)]">
          <button type="button" disabled={isSubmitting} onClick={handleClose} className="px-4 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50 cursor-pointer">
            {isSubmitting ? "Scheduling Flight..." : "Confirm & Schedule Flight"}
          </button>
        </div>
      </form>
    </EditorialModal>
  );
}
