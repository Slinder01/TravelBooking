"use client";

import { m } from "motion/react";
import {
  CheckIcon,
  ChildPassengerIcon,
  MinusIcon,
  PlusIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { CollapsibleSection, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { HotelSelectDropdown, type VoyaSelectOption } from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { RoomGuestAssignment } from "@/types/bookings";
import { HotelRoom } from "@/types/hotels";
import { cn } from "@/lib/utils";

const CHILD_AGE_OPTIONS: VoyaSelectOption[] = Array.from({ length: 18 }, (_, age) => ({
  value: String(age),
  label: age === 0 ? "Under 1 year" : age === 1 ? "1 year old" : `${age} years old`,
}));

interface ChildSlot {
  slotId: string;
  slotIndex: number;
}

function buildChildSlots(roomKey: string, count: number): ChildSlot[] {
  const slots: ChildSlot[] = [];
  for (let idx = 0; idx < count; idx += 1) {
    slots.push({ slotId: `${roomKey}-child-${idx + 1}`, slotIndex: idx });
  }
  return slots;
}

interface HotelBookingRoomCardProps {
  room: HotelRoom;
  roomKey: string;
  roomTitle: string;
  roomThumb: string;
  nights: number;
  maxOccupancy: number;
  isSelected: boolean;
  assignment: RoomGuestAssignment;
  childAges: number[];
  onToggle: () => void;
  onUpdateGuests: (field: "adults" | "children", nextValue: number) => void;
  onChangeChildAge: (childIndex: number, age: number) => void;
}

export function HotelBookingRoomCard({
  room,
  roomKey,
  roomTitle,
  roomThumb,
  nights,
  maxOccupancy,
  isSelected,
  assignment,
  childAges,
  onToggle,
  onUpdateGuests,
  onChangeChildAge,
}: HotelBookingRoomCardProps) {
  const { formatPrice } = useCurrency();
  const roomTotal = Number(room.pricePerNight || 0) * nights;
  const childSlots = buildChildSlots(roomKey, assignment.children);

  return (
    <article
      className={cn(
        "border p-5 sm:p-6 rounded-none rounded-br-[25px] space-y-5 transition-colors",
        isSelected
          ? "border-[var(--ink)] bg-[var(--panel-gray)]/35"
          : "border-[var(--rule)] hover:border-[var(--ink)] bg-white"
      )}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <div className="relative w-full sm:w-44 h-40 sm:h-28 overflow-hidden rounded-none rounded-br-[18px] bg-[var(--panel-gray)] shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={roomThumb}
              alt={roomTitle}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h3 className="text-xl font-bold text-[var(--ink)]">{roomTitle}</h3>
            {room.description && (
              <p className="text-sm text-[var(--muted)]">{room.description}</p>
            )}
            <p className="text-xs font-medium text-[var(--muted)] flex items-center gap-1.5 tabular-nums">
              <UsersIcon className="w-3.5 h-3.5" />
              <span>Up to {maxOccupancy} guests</span>
            </p>
          </div>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 tabular-nums">
          <div className="sm:text-right">
            <p className="text-xl font-bold text-[var(--ink)]">
              {formatPrice(Number(room.pricePerNight || 0))}
              <span className="text-xs font-normal text-[var(--muted)]"> / night</span>
            </p>
            <p className="text-xs text-[var(--muted)]">
              {formatPrice(roomTotal)} for {nights} {nights === 1 ? "night" : "nights"}
            </p>
          </div>

          <button
            type="button"
            onClick={onToggle}
            aria-pressed={isSelected}
            className={cn(
              "inline-flex items-center gap-2 h-10 px-5 text-sm font-bold rounded-full cursor-pointer",
              TACTILE_BUTTON,
              isSelected
                ? "bg-[var(--ink)] text-white"
                : "border border-[var(--ink)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-white"
            )}
          >
            {isSelected && (
              <m.span
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 20 }}
                className="inline-flex"
              >
                <CheckIcon className="w-4 h-4" />
              </m.span>
            )}
            <span>{isSelected ? "Selected" : "Select Room"}</span>
          </button>
        </div>
      </div>

      <CollapsibleSection isOpen={isSelected}>
        <div className="border-t border-[var(--rule)] pt-4 flex flex-wrap items-center gap-6 text-sm tabular-nums">
          <GuestStepper
            icon={<UserIcon className="w-4 h-4" />}
            label="Adults"
            hint="Age 18+"
            value={assignment.adults}
            disableDecrease={assignment.adults <= 0}
            disableIncrease={assignment.adults + assignment.children >= maxOccupancy}
            onDecrease={() => onUpdateGuests("adults", assignment.adults - 1)}
            onIncrease={() => onUpdateGuests("adults", assignment.adults + 1)}
            decreaseLabel="Decrease adults"
            increaseLabel="Increase adults"
          />

          <GuestStepper
            icon={<ChildPassengerIcon className="w-4 h-4" />}
            label="Children"
            hint="Age 0–17"
            value={assignment.children}
            disableDecrease={assignment.children <= 0}
            disableIncrease={assignment.adults + assignment.children >= maxOccupancy}
            onDecrease={() => onUpdateGuests("children", assignment.children - 1)}
            onIncrease={() => onUpdateGuests("children", assignment.children + 1)}
            decreaseLabel="Decrease children"
            increaseLabel="Increase children"
          />

          {childSlots.map((slot) => (
            <div key={slot.slotId} className="flex items-center gap-2.5 text-sm">
              <span className="text-xs font-semibold text-[var(--muted)] whitespace-nowrap">
                Child {slot.slotIndex + 1} age
              </span>
              <div className="w-36">
                <HotelSelectDropdown
                  value={childAges[slot.slotIndex] !== undefined && childAges[slot.slotIndex] >= 0 ? String(childAges[slot.slotIndex]) : ""}
                  options={CHILD_AGE_OPTIONS}
                  placeholder="Select age"
                  ariaLabel={`Child ${slot.slotIndex + 1} age`}
                  onChange={(val) =>
                    onChangeChildAge(slot.slotIndex, val === "" ? -1 : Number(val))
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </CollapsibleSection>
    </article>
  );
}

function GuestStepper({
  icon,
  label,
  hint,
  value,
  disableDecrease,
  disableIncrease,
  onDecrease,
  onIncrease,
  decreaseLabel,
  increaseLabel,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  value: number;
  disableDecrease: boolean;
  disableIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-8 h-8 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)]">
        {icon}
      </span>
      <div>
        <div className="text-sm font-semibold text-[var(--ink)]">{label}</div>
        <div className="text-xs text-[var(--muted)]">{hint}</div>
      </div>
      <div className="flex items-center gap-2 bg-[var(--panel-gray)]/70 border border-[var(--rule)] rounded-full p-1">
        <button
          type="button"
          disabled={disableDecrease}
          onClick={onDecrease}
          aria-label={decreaseLabel}
          className="w-7 h-7 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-35 cursor-pointer transition-[transform,border-color] duration-150 active:scale-90 disabled:active:scale-100"
        >
          <MinusIcon className="w-3.5 h-3.5" />
        </button>
        <span className="w-6 text-center font-bold">{value}</span>
        <button
          type="button"
          disabled={disableIncrease}
          onClick={onIncrease}
          aria-label={increaseLabel}
          className="w-7 h-7 rounded-full bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-35 cursor-pointer transition-[transform,border-color] duration-150 active:scale-90 disabled:active:scale-100"
        >
          <PlusIcon className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
