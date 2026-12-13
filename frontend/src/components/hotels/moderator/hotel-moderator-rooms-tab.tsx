"use client";

import type { FormEvent } from "react";
import { BedIcon, CheckIcon, PlusIcon, RestartIcon, UsersIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { useCurrency } from "@/components/providers/currency-provider";
import { resolveRoomImage } from "@/lib/hotel-media";
import type { HotelRoom } from "@/types/hotels";
import { parseGuardedNumber } from "./hotel-moderator-shared";

interface HotelModeratorRoomsTabProps {
  rooms: HotelRoom[];
  hotelImages?: string[];
  loading: boolean;
  editingRoomId: string | null;
  confirmDeleteRoomId: string | null;
  roomNumber: string;
  setRoomNumber: (v: string) => void;
  roomType: string;
  setRoomType: (v: string) => void;
  beds: number;
  setBeds: (v: number) => void;
  maxOccupancy: number;
  setMaxOccupancy: (v: number) => void;
  pricePerNight: number;
  setPricePerNight: (v: number) => void;
  onCancelEdit: () => void;
  onSubmitRoom: (e: FormEvent) => void;
  onStartEditRoom: (room: HotelRoom) => void;
  onRequestDeleteRoom: (roomId: string | null) => void;
  onConfirmDeleteRoom: (roomId: string) => void;
}

export function HotelModeratorRoomsTab({
  rooms,
  hotelImages,
  loading,
  editingRoomId,
  confirmDeleteRoomId,
  roomNumber,
  setRoomNumber,
  roomType,
  setRoomType,
  beds,
  setBeds,
  maxOccupancy,
  setMaxOccupancy,
  pricePerNight,
  setPricePerNight,
  onCancelEdit,
  onSubmitRoom,
  onStartEditRoom,
  onRequestDeleteRoom,
  onConfirmDeleteRoom,
}: HotelModeratorRoomsTabProps) {
  const { formatPrice } = useCurrency();

  return (
    <div className="space-y-8">
      <form
        onSubmit={onSubmitRoom}
        className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
              {editingRoomId ? "Edit Room Details" : "Add a Room to Inventory"}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-1">
              Configure room numbering, category, sleeping capacity, and base nightly rate in EGP.
            </p>
          </div>
          {editingRoomId && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-sm">
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Room Number *
            </span>
            <input
              required
              placeholder="109"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Room Category *
            </span>
            <input
              required
              placeholder="Deluxe Nile Suite"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value)}
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Beds *</span>
            <input
              type="number"
              min={1}
              required
              value={beds}
              onChange={(e) => setBeds(parseGuardedNumber(e.target.value, 1))}
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Max Guests *
            </span>
            <input
              type="number"
              min={1}
              required
              value={maxOccupancy}
              onChange={(e) => setMaxOccupancy(parseGuardedNumber(e.target.value, 1))}
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Base Rate (EGP / night) *
            </span>
            <input
              type="number"
              min={1}
              step="1"
              required
              value={pricePerNight}
              onChange={(e) => setPricePerNight(parseGuardedNumber(e.target.value, 1))}
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none"
            />
          </label>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={loading}
            className={`h-11 px-7 rounded-full bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 ${TACTILE_BUTTON}`}
          >
            {loading ? (
              <RestartIcon className="w-4 h-4 animate-spin" />
            ) : editingRoomId ? (
              <CheckIcon className="w-4 h-4" />
            ) : (
              <PlusIcon className="w-4 h-4" />
            )}
            <span>
              {loading
                ? editingRoomId
                  ? "Saving…"
                  : "Adding…"
                : editingRoomId
                  ? "Save Room Changes"
                  : "Add Room"}
            </span>
          </button>
        </div>
      </form>

      {rooms.length === 0 ? (
        <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-12 text-center">
          <BedIcon className="w-8 h-8 text-[var(--muted)] mx-auto mb-3" />
          <p className="text-base font-bold text-[var(--ink)]">No rooms configured yet</p>
          <p className="text-sm text-[var(--muted)] mt-1">
            Add your first room above to make this property bookable.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {rooms.map((room, idx) => {
            const img = resolveRoomImage(room.images, idx, hotelImages);
            const confirming = confirmDeleteRoomId === room._id;
            return (
              <article
                key={room._id}
                className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] overflow-hidden flex flex-col justify-between hover:border-[var(--ink)] transition-colors"
              >
                <div>
                  <div className="relative aspect-[16/10] bg-[var(--panel-gray)] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img}
                      alt={room.name ?? room.type ?? "Hotel room"}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    {room.roomNumber && (
                      <span className="absolute left-3 top-3 bg-white/95 backdrop-blur-xs border border-[var(--rule)] px-2.5 py-1 text-xs font-bold text-[var(--ink)] tabular-nums">
                        Room {room.roomNumber}
                      </span>
                    )}
                  </div>

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-lg font-bold text-[var(--ink)] leading-snug">
                        {room.type ?? room.roomType ?? room.name ?? "Standard Room"}
                      </h3>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-bold text-[var(--ink)] tabular-nums">
                          {formatPrice(room.pricePerNight)}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">per night</p>
                      </div>
                    </div>

                    {room.description && (
                      <p className="text-xs text-[var(--muted)] line-clamp-2 leading-relaxed">
                        {room.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <UsersIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
                        Up to {room.maxOccupancy ?? room.capacity ?? 2} guests
                      </span>
                      {room.beds && (
                        <span className="inline-flex items-center gap-1.5">
                          <BedIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
                          {room.beds} {room.beds === 1 ? "bed" : "beds"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-4 border-t border-[var(--rule)] flex items-center justify-between gap-2 bg-[var(--panel-gray)]/25">
                  {confirming ? (
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="text-xs font-medium text-[var(--status-alert)]">
                        Remove this room?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => onConfirmDeleteRoom(room._id)}
                          className="h-8 px-3.5 rounded-full bg-[var(--status-alert)] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteRoom(null)}
                          className="h-8 px-3 rounded-full border border-[var(--rule)] bg-white text-xs font-medium text-[var(--ink)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartEditRoom(room)}
                        className="h-9 px-4 rounded-full border border-[var(--ink)] bg-white hover:bg-[var(--ink)] hover:text-white text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer"
                      >
                        Edit Room
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteRoom(room._id)}
                        className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--status-alert)] text-xs font-medium text-[var(--muted)] hover:text-[var(--status-alert)] transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
