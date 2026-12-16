"use client";

import { useState } from "react";
import { AnimatePresence, m } from "motion/react";
import {
  BedIcon,
  CheckIcon,
  ChildPassengerIcon,
  GalleryIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/icons";
import {
  CollapsibleSection,
  KINETIC_EASE,
  KINETIC_TAP_SPRING,
} from "@/components/ui/micro-interactions";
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
  photoCount: number;
  nights: number;
  maxOccupancy: number;
  isSelected: boolean;
  assignment: RoomGuestAssignment;
  childAges: number[];
  onPreviewPhoto: () => void;
  onToggle: () => void;
  onUpdateGuests: (field: "adults" | "children", nextValue: number) => void;
  onChangeChildAge: (childIndex: number, age: number) => void;
}

export function HotelBookingRoomCard({
  room,
  roomKey,
  roomTitle,
  roomThumb,
  photoCount,
  nights,
  maxOccupancy,
  isSelected,
  assignment,
  childAges,
  onPreviewPhoto,
  onToggle,
  onUpdateGuests,
  onChangeChildAge,
}: HotelBookingRoomCardProps) {
  const { formatPrice } = useCurrency();
  const [lockPulseId, setLockPulseId] = useState(0);
  const roomTotal = Number(room.pricePerNight || 0) * nights;
  const childSlots = buildChildSlots(roomKey, assignment.children);

  function handleSelectClick() {
    if (!isSelected) {
      setLockPulseId((id) => id + 1);
    }
    onToggle();
  }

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
          <button
            type="button"
            onClick={onPreviewPhoto}
            aria-label={`View ${roomTitle} photos`}
            className="relative w-full sm:w-48 h-44 sm:h-32 overflow-hidden rounded-none rounded-br-[18px] bg-[var(--panel-gray)] shrink-0 cursor-pointer group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={roomThumb}
              alt={roomTitle}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
            />
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-sm text-white text-[11px] font-semibold transition-colors group-hover:bg-[var(--ink)]">
              {photoCount > 1 ? (
                <>
                  <GalleryIcon className="w-3 h-3" />
                  <span className="tabular-nums">{photoCount}</span>
                </>
              ) : (
                <>
                  <MaximizeIcon className="w-3 h-3" />
                  <span>View</span>
                </>
              )}
            </span>
          </button>
          <div className="space-y-2 min-w-0">
            <h3 className="text-xl font-bold tracking-[-0.015em] text-[var(--ink)]">
              {roomTitle}
            </h3>
            {room.description && (
              <p className="text-sm leading-relaxed text-[var(--muted)]">{room.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[var(--muted)] tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                <UsersIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                <span>Up to {maxOccupancy} guests</span>
              </span>
              {(room.roomType || room.type) &&
                !roomTitle
                  .toLowerCase()
                  .includes((room.roomType || room.type || "").toLowerCase()) && (
                  <span className="inline-flex items-center gap-1.5">
                    <BedIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                    <span>{room.roomType || room.type}</span>
                  </span>
                )}
            </div>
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

          <m.button
            type="button"
            onClick={handleSelectClick}
            aria-pressed={isSelected}
            whileTap={{ scale: 0.95 }}
            transition={KINETIC_TAP_SPRING}
            className={cn(
              "relative overflow-visible inline-flex items-center justify-center gap-2 h-10 min-w-[146px] px-5 text-sm font-bold rounded-full cursor-pointer select-none transition-[color,background-color,border-color] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2",
              isSelected
                ? "bg-[var(--ink)] text-white border border-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--midnight)]"
                : "border border-[var(--ink)] bg-white text-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--panel-gray)]"
            )}
          >
            <span className="relative inline-flex items-center justify-center w-4 h-4 overflow-visible shrink-0">
              <AnimatePresence>
                {lockPulseId > 0 && isSelected && (
                  <m.span
                    key={lockPulseId}
                    aria-hidden="true"
                    initial={{ scale: 0.55, opacity: 0.75 }}
                    animate={{ scale: 1.9, opacity: 0 }}
                    transition={{ duration: 0.28, ease: KINETIC_EASE }}
                    className="pointer-events-none absolute w-4 h-4 rounded-full border-[1.5px] border-white/80"
                  />
                )}
              </AnimatePresence>
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={isSelected ? "selected-icon" : "idle-icon"}
                  initial={
                    isSelected
                      ? { scale: 0.6, rotate: -40, opacity: 0 }
                      : { scale: 0.7, rotate: 45, opacity: 0 }
                  }
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  exit={
                    isSelected
                      ? { scale: 0.6, rotate: -30, opacity: 0 }
                      : { scale: 0.6, rotate: 90, opacity: 0 }
                  }
                  transition={{ duration: 0.2, ease: KINETIC_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  {isSelected ? (
                    <CheckIcon className="w-4 h-4" />
                  ) : (
                    <PlusIcon className="w-3.5 h-3.5" />
                  )}
                </m.span>
              </AnimatePresence>
            </span>

            <span className="relative inline-flex overflow-hidden h-[1.25em] leading-[1.25]">
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={isSelected ? "selected-label" : "idle-label"}
                  initial={{ y: isSelected ? 8 : -8, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: isSelected ? -8 : 8, opacity: 0 }}
                  transition={{ duration: 0.16, ease: KINETIC_EASE }}
                  className="inline-block whitespace-nowrap"
                >
                  {isSelected ? "Selected" : "Select Room"}
                </m.span>
              </AnimatePresence>
            </span>
          </m.button>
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
