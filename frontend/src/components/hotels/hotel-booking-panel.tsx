"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { m } from "motion/react";
import { BedIcon, RestartIcon } from "@/components/ui/icons";
import { KINETIC_TAP_SPRING, KineticTakeoffArrow } from "@/components/ui/micro-interactions";
import { useCurrency } from "@/components/providers/currency-provider";
import { HotelBookingRoomCard } from "@/components/hotels/hotel-booking-room-card";
import { PhotoLightboxModal } from "@/components/hotels/hotel-photo-gallery";
import { createHotelBookingsBatchAction } from "@/lib/bookings-server";
import { resolveRoomImage } from "@/lib/hotel-media";
import { RoomGuestAssignment } from "@/types/bookings";
import { HotelRoom } from "@/types/hotels";

interface HotelBookingPanelProps {
  hotelId: string;
  hotelName: string;
  hotelImages?: string[];
  checkIn?: string;
  checkOut?: string;
  rooms: HotelRoom[];
}

function getRoomKey(room: HotelRoom, index: number): string {
  return room._id || `room-${index}`;
}

function getRoomTitle(room: HotelRoom, index: number): string {
  return (
    room.name ||
    (room.roomNumber && room.type
      ? `Room ${room.roomNumber} — ${room.type}`
      : room.type || room.roomType || `Room ${room.roomNumber ?? index + 1}`)
  );
}

function getRoomMaxOccupancy(room: HotelRoom): number {
  const raw = room.maxOccupancy ?? room.capacity;
  return typeof raw === "number" && raw > 0 ? raw : 4;
}

function calculateNights(checkIn?: string, checkOut?: string): number {
  if (!checkIn || !checkOut) return 1;
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffMs = end.getTime() - start.getTime();
  const nights = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return nights > 0 ? nights : 1;
}

function validateSelection(
  checkIn: string | undefined,
  checkOut: string | undefined,
  selectedRooms: { room: HotelRoom; index: number; key: string }[],
  getAssignment: (key: string) => RoomGuestAssignment
): string | null {
  if (!checkIn || !checkOut) {
    return "Please select both Check-in and Check-out dates above first.";
  }
  if (new Date(checkOut) <= new Date(checkIn)) {
    return "Check-out date must be after check-in date.";
  }
  if (selectedRooms.length === 0) {
    return "Select at least one room to proceed with reservation.";
  }

  let totalAdults = 0;
  for (const { room, index, key } of selectedRooms) {
    const maxOcc = getRoomMaxOccupancy(room);
    const assign = getAssignment(key);
    totalAdults += assign.adults;
    if (assign.adults + assign.children > maxOcc) {
      return `${getRoomTitle(room, index)} exceeds maximum occupancy of ${maxOcc} guests.`;
    }
  }
  if (totalAdults < 1) {
    return "At least one adult is required per reservation.";
  }
  return null;
}

export function HotelBookingPanel({
  hotelId,
  hotelName,
  hotelImages,
  checkIn,
  checkOut,
  rooms,
}: HotelBookingPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [guestAssignments, setGuestAssignments] = useState<
    Record<string, RoomGuestAssignment>
  >({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const router = useRouter();
  const [ages, setAges] = useState<Record<string, number[]>>({});
  const [lightboxState, setLightboxState] = useState<{
    title: string;
    images: string[];
    index: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const { formatPrice } = useCurrency();

  const nights = useMemo(
    () => calculateNights(checkIn, checkOut),
    [checkIn, checkOut]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  function ensureAssignment(roomId: string): RoomGuestAssignment {
    return guestAssignments[roomId] ?? { adults: 1, children: 0 };
  }

  function toggleRoomSelection(room: HotelRoom, index: number) {
    const key = getRoomKey(room, index);
    const isCurrentlySelected = selectedIdSet.has(key);
    setErrorMsg(null);
    setRequiresAuth(false);

    setSelectedIds((prev) =>
      isCurrentlySelected
        ? prev.filter((item) => item !== key)
        : prev.includes(key)
          ? prev
          : [...prev, key]
    );

    if (!isCurrentlySelected) {
      setGuestAssignments((curr) => ({
        ...curr,
        [key]: curr[key] ?? { adults: 1, children: 0 },
      }));
    }
  }

  function updateGuests(
    roomKey: string,
    maxOccupancy: number,
    field: "adults" | "children",
    nextValue: number
  ) {
    const safeVal = Math.max(0, Math.min(maxOccupancy, nextValue));
    setGuestAssignments((prev) => {
      const current = prev[roomKey] ?? { adults: 1, children: 0 };
      const updated: RoomGuestAssignment = {
        ...current,
        [field]: safeVal,
      };
      const total = updated.adults + updated.children;
      if (total > maxOccupancy) {
        const overflow = total - maxOccupancy;
        if (field === "children") {
          updated.children = Math.max(0, updated.children - overflow);
        } else {
          updated.adults = Math.max(0, updated.adults - overflow);
        }
      }
      return { ...prev, [roomKey]: updated };
    });
  }

  function updateChildAge(roomKey: string, childIndex: number, age: number) {
    setAges((prev) => {
      const next = [...(prev[roomKey] ?? [])];
      next[childIndex] = age;
      return { ...prev, [roomKey]: next };
    });
  }

  const selectedRooms = useMemo(() => {
    return rooms
      .map((room, index) => ({ room, index, key: getRoomKey(room, index) }))
      .filter(({ key }) => selectedIdSet.has(key));
  }, [rooms, selectedIdSet]);

  const totalPrice = useMemo(() => {
    return selectedRooms.reduce(
      (sum, { room }) =>
        sum +
        (typeof room.totalPrice === "number" && Number.isFinite(room.totalPrice)
          ? room.totalPrice
          : Number(room.pricePerNight || 0) * nights),
      0
    );
  }, [selectedRooms, nights]);

  function handleReserve() {
    setErrorMsg(null);
    setRequiresAuth(false);

    const validationError = validateSelection(
      checkIn,
      checkOut,
      selectedRooms,
      ensureAssignment
    );
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const inputs = selectedRooms.map(({ room, key }) => {
      const assign = ensureAssignment(key);
      return {
        hotelId,
        roomId: room._id || "",
        checkInDate: checkIn!,
        checkOutDate: checkOut!,
        adults: assign.adults,
        children: assign.children,
        childAges: Array.from({ length: assign.children }, (_, i) => ages[key]?.[i] ?? -1),
      };
    });
    if (inputs.some((room) => room.childAges.includes(-1))) {
      setErrorMsg("Select an age for each child.");
      return;
    }
    startTransition(async () => {
      const result = await createHotelBookingsBatchAction(inputs);
      if (!result.ok) {
        setErrorMsg(result.message || "Unable to create reservation.");
        setRequiresAuth(Boolean(result.requiresAuth));
        return;
      }
      if (result.booking) router.push(`/payments/hotel/${result.booking._id}`);
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {rooms.map((room, index) => {
          const key = getRoomKey(room, index);
          const title = getRoomTitle(room, index);
          const maxOccupancy = getRoomMaxOccupancy(room);
          const thumb = resolveRoomImage(room.images, index, hotelImages);
          const roomPhotos = (room.images ?? []).filter(
            (u) => typeof u === "string" && u.trim().length > 0
          );
          const lightboxImages = roomPhotos.length > 0 ? roomPhotos : [thumb];
          return (
            <HotelBookingRoomCard
              key={key}
              room={room}
              roomKey={key}
              roomTitle={title}
              roomThumb={thumb}
              photoCount={lightboxImages.length}
              nights={nights}
              maxOccupancy={maxOccupancy}
              isSelected={selectedIdSet.has(key)}
              assignment={ensureAssignment(key)}
              childAges={ages[key] ?? []}
              onPreviewPhoto={() =>
                setLightboxState({
                  title,
                  images: lightboxImages,
                  index: 0,
                })
              }
              onToggle={() => toggleRoomSelection(room, index)}
              onUpdateGuests={(field, val) => updateGuests(key, maxOccupancy, field, val)}
              onChangeChildAge={(childIndex, age) => updateChildAge(key, childIndex, age)}
            />
          );
        })}
      </div>

      <PhotoLightboxModal
        title={lightboxState?.title ?? hotelName}
        images={lightboxState?.images ?? []}
        activeIndex={lightboxState ? lightboxState.index : null}
        onChangeIndex={(next) =>
          setLightboxState((prev) => (prev ? { ...prev, index: next } : null))
        }
        onClose={() => setLightboxState(null)}
      />

      <div className="border border-[var(--ink)] bg-white p-6 rounded-none rounded-br-[25px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1 tabular-nums">
          <p className="text-xs font-medium text-[var(--muted)] inline-flex items-center gap-1.5">
            <BedIcon className="w-3.5 h-3.5 text-[var(--ink)] shrink-0" />
            <span>
              {hotelName} · {selectedRooms.length}{" "}
              {selectedRooms.length === 1 ? "room" : "rooms"} selected · {nights}{" "}
              {nights === 1 ? "night" : "nights"}
            </span>
          </p>
          <p className="text-2xl font-bold text-[var(--ink)]">
            {formatPrice(totalPrice)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/hotel-bookings"
            className="h-11 px-5 border border-[var(--rule)] hover:border-[var(--ink)] text-sm font-semibold text-[var(--ink)] rounded-full inline-flex items-center transition-colors"
          >
            My Bookings
          </Link>
          <m.button
            type="button"
            disabled={isPending || selectedRooms.length === 0}
            onClick={handleReserve}
            whileTap={selectedRooms.length > 0 ? { scale: 0.94 } : undefined}
            transition={KINETIC_TAP_SPRING}
            className="h-11 px-6 bg-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#303131] text-white text-sm font-bold rounded-full inline-flex items-center gap-2 cursor-pointer select-none disabled:opacity-40 disabled:cursor-not-allowed transition-colors group"
          >
            {isPending && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{isPending ? "Reserving..." : "Continue to payment"}</span>
            {!isPending && <KineticTakeoffArrow className="w-4 h-4 text-white" />}
          </m.button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)] p-5 space-y-2.5"
        >
          <p className="text-sm font-medium">{errorMsg}</p>
          {requiresAuth && (
            <Link
              href="/login"
              className="inline-flex h-9 items-center px-4 bg-[var(--ink)] text-white text-xs font-bold rounded-full"
            >
              Sign In to Continue
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
