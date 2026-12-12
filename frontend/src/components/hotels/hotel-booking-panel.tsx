"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { createHotelBookingsBatchAction } from "@/lib/bookings-server";
import { HotelBookingRecord, RoomGuestAssignment } from "@/types/bookings";
import { HotelRoom } from "@/types/hotels";

interface HotelBookingPanelProps {
  hotelId: string;
  hotelName: string;
  checkIn?: string;
  checkOut?: string;
  rooms: HotelRoom[];
}

function getRoomKey(room: HotelRoom, index: number): string {
  return room._id || `room-${index}`;
}

function getRoomTitle(room: HotelRoom, index: number): string {
  return room.name || room.roomType || `Room ${index + 1}`;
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

export function HotelBookingPanel({
  hotelId,
  hotelName,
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
  const [createdBookings, setCreatedBookings] = useState<HotelBookingRecord[]>(
    []
  );
  const [isPending, startTransition] = useTransition();

  const nights = useMemo(
    () => calculateNights(checkIn, checkOut),
    [checkIn, checkOut]
  );

  function ensureAssignment(roomId: string): RoomGuestAssignment {
    return guestAssignments[roomId] ?? { adults: 1, children: 0 };
  }

  function toggleRoomSelection(room: HotelRoom, index: number) {
    const key = getRoomKey(room, index);
    setErrorMsg(null);
    setRequiresAuth(false);

    setSelectedIds((prev) => {
      if (prev.includes(key)) {
        return prev.filter((item) => item !== key);
      }
      setGuestAssignments((curr) => ({
        ...curr,
        [key]: curr[key] ?? { adults: 1, children: 0 },
      }));
      return [...prev, key];
    });
  }

  function updateGuests(
    roomKey: string,
    maxOccupancy: number,
    field: "adults" | "children",
    nextValue: number
  ) {
    const safeVal = Math.max(field === "adults" ? 1 : 0, Math.min(17, nextValue));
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
          updated.adults = Math.max(1, updated.adults - overflow);
        }
      }
      return { ...prev, [roomKey]: updated };
    });
  }

  const selectedRooms = useMemo(() => {
    return rooms
      .map((room, index) => ({ room, index, key: getRoomKey(room, index) }))
      .filter(({ key }) => selectedIds.includes(key));
  }, [rooms, selectedIds]);

  const totalPrice = useMemo(() => {
    return selectedRooms.reduce(
      (sum, { room }) => sum + Number(room.pricePerNight || 0) * nights,
      0
    );
  }, [selectedRooms, nights]);

  function handleReserve() {
    setErrorMsg(null);
    setRequiresAuth(false);
    setCreatedBookings([]);

    if (!checkIn || !checkOut) {
      setErrorMsg("Please select both Check-in and Check-out dates above first.");
      return;
    }

    if (new Date(checkOut) <= new Date(checkIn)) {
      setErrorMsg("Check-out date must be after check-in date.");
      return;
    }

    if (selectedRooms.length === 0) {
      setErrorMsg("Select at least one room to proceed with reservation.");
      return;
    }

    let totalAdults = 0;
    for (const { room, index, key } of selectedRooms) {
      const maxOcc = getRoomMaxOccupancy(room);
      const assign = ensureAssignment(key);
      totalAdults += assign.adults;
      if (assign.adults + assign.children > maxOcc) {
        setErrorMsg(
          `${getRoomTitle(room, index)} exceeds maximum occupancy of ${maxOcc} guests.`
        );
        return;
      }
    }

    if (totalAdults < 1) {
      setErrorMsg("At least one adult is required per reservation.");
      return;
    }

    const inputs = selectedRooms.map(({ room, key }) => {
      const assign = ensureAssignment(key);
      return {
        hotelId,
        roomId: room._id || "",
        checkInDate: checkIn,
        checkOutDate: checkOut,
        adults: assign.adults,
        children: assign.children,
        guests: assign.adults + assign.children,
      };
    });
    startTransition(async () => {
      const result = await createHotelBookingsBatchAction(inputs);
      if (!result.ok) {
        setErrorMsg(result.message || "Unable to create reservation.");
        setRequiresAuth(Boolean(result.requiresAuth));
        return;
      }
      setCreatedBookings(result.bookings ?? []);
      setSelectedIds([]);
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {rooms.map((room, index) => {
          const key = getRoomKey(room, index);
          const isSelected = selectedIds.includes(key);
          const maxOccupancy = getRoomMaxOccupancy(room);
          const assignment = ensureAssignment(key);
          const roomTotal = Number(room.pricePerNight || 0) * nights;

          return (
            <article
              key={key}
              className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-normal">
                    {getRoomTitle(room, index)}
                  </h3>
                  {room.description && (
                    <p className="text-sm text-[var(--muted)]">
                      {room.description}
                    </p>
                  )}
                  <p className="text-sm tabular-nums">
                    Max Occupancy: {maxOccupancy} guests
                  </p>
                </div>

                <div className="flex sm:flex-col items-start sm:items-end justify-between gap-2 tabular-nums">
                  <div>
                    <p className="text-lg">
                      ${Number(room.pricePerNight).toLocaleString()} / night
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      ${roomTotal.toLocaleString()} for {nights}{" "}
                      {nights === 1 ? "night" : "nights"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleRoomSelection(room, index)}
                    className="border border-[var(--rule)] px-4 py-2 text-sm rounded-full cursor-pointer"
                  >
                    {isSelected ? "Selected" : "Select Room"}
                  </button>
                </div>
              </div>

              {isSelected && (
                <div className="border-t border-[var(--rule)] pt-4 flex flex-wrap items-center gap-6 text-sm tabular-nums">
                  <label className="flex items-center gap-2">
                    <span>Adults (18+)</span>
                    <input
                      type="number"
                      min={1}
                      max={maxOccupancy}
                      value={assignment.adults}
                      onChange={(e) =>
                        updateGuests(
                          key,
                          maxOccupancy,
                          "adults",
                          Number(e.target.value)
                        )
                      }
                      className="w-20 border border-[var(--rule)] bg-transparent px-2.5 py-1.5 rounded-none"
                    />
                  </label>

                  <label className="flex items-center gap-2">
                    <span>Children (0–17)</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, maxOccupancy - 1)}
                      value={assignment.children}
                      onChange={(e) =>
                        updateGuests(
                          key,
                          maxOccupancy,
                          "children",
                          Number(e.target.value)
                        )
                      }
                      className="w-20 border border-[var(--rule)] bg-transparent px-2.5 py-1.5 rounded-none"
                    />
                  </label>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1 tabular-nums">
          <p className="text-sm text-[var(--muted)]">
            {hotelName} • {selectedRooms.length} room(s) selected • {nights}{" "}
            {nights === 1 ? "night" : "nights"}
          </p>
          <p className="text-xl font-normal">
            Estimated Total: ${totalPrice.toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/hotel-bookings"
            className="border border-[var(--rule)] px-5 py-2.5 text-sm rounded-full"
          >
            My Bookings
          </Link>
          <button
            type="button"
            disabled={isPending || selectedRooms.length === 0}
            onClick={handleReserve}
            className="border border-[var(--rule)] px-6 py-2.5 text-sm rounded-full cursor-pointer disabled:opacity-50"
          >
            {isPending ? "Reserving..." : "Reserve Selected Rooms"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-5 space-y-2">
          <p className="text-sm">{errorMsg}</p>
          {requiresAuth && (
            <Link
              href="/login"
              className="inline-block border border-[var(--rule)] px-4 py-1.5 text-xs rounded-full"
            >
              Go to Sign In
            </Link>
          )}
        </div>
      )}

      {createdBookings.length > 0 && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] space-y-3">
          <p className="text-base font-normal">
            Reservation created ({createdBookings.length})
          </p>
          <ul className="space-y-2 text-sm tabular-nums">
            {createdBookings.map((b) => (
              <li
                key={b._id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-2"
              >
                <span>
                  Ref #{b._id} • Status: {b.status}
                </span>
                <Link
                  href={`/hotel-bookings/${b._id}`}
                  className="border border-[var(--rule)] px-4 py-1 text-xs rounded-full"
                >
                  View Reservation
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}