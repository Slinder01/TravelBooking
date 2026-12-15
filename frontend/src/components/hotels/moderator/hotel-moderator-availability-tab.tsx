"use client";

import { useState, type FormEvent } from "react";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { useCurrency } from "@/components/providers/currency-provider";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import { SlidingTabIndicator, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import type { RoomAvailabilityRecord } from "@/lib/hotel-moderator";
import type { HotelRoom } from "@/types/hotels";
import {
  formatShortIsoDate,
  parseGuardedNumber,
} from "./hotel-moderator-shared";

interface HotelModeratorAvailabilityTabProps {
  loading: boolean;
  roomById: Map<string, HotelRoom>;
  roomOptions: VoyaSelectOption[];
  filterRoomOptions: VoyaSelectOption[];
  targetRoomId: string;
  onSelectTargetRoom: (id: string) => void;
  availDate: string;
  setAvailDate: (v: string) => void;
  availStartDate: string;
  setAvailStartDate: (v: string) => void;
  availEndDate: string;
  setAvailEndDate: (v: string) => void;
  availCount: number;
  setAvailCount: (v: number) => void;
  availPrice: number;
  setAvailPrice: (v: number) => void;
  isBlocked: boolean;
  setIsBlocked: (v: boolean) => void;
  onCreateAvailability: (e: FormEvent) => void;
  editingAvailRecord: RoomAvailabilityRecord | null;
  setEditingAvailRecord: (rec: RoomAvailabilityRecord | null) => void;
  editAvailCount: number;
  setEditAvailCount: (v: number) => void;
  editAvailStartDate: string;
  setEditAvailStartDate: (v: string) => void;
  editAvailEndDate: string;
  setEditAvailEndDate: (v: string) => void;
  onSaveAvailabilityEdit: (
    e: FormEvent,
    overrides?: { price?: number; isBlocked?: boolean }
  ) => void;
  onStartEditAvailability: (rec: RoomAvailabilityRecord) => void;
  filteredCount: number;
  pagedAvailability: RoomAvailabilityRecord[];
  availFilterRoomId: string;
  onFilterRoomChange: (id: string) => void;
  availFilterStatus: "all" | "available" | "blocked";
  onFilterStatusChange: (status: "all" | "available" | "blocked") => void;
  safeAvailPage: number;
  totalAvailPages: number;
  onPageChange: (page: number) => void;
}

function AvailabilityCreateForm({
  loading,
  roomOptions,
  targetRoomId,
  onSelectTargetRoom,
  availDate,
  setAvailDate,
  availStartDate,
  setAvailStartDate,
  availEndDate,
  setAvailEndDate,
  availCount,
  setAvailCount,
  availPrice,
  setAvailPrice,
  isBlocked,
  setIsBlocked,
  onSubmit,
}: {
  loading: boolean;
  roomOptions: VoyaSelectOption[];
  targetRoomId: string;
  onSelectTargetRoom: (id: string) => void;
  availDate: string;
  setAvailDate: (v: string) => void;
  availStartDate: string;
  setAvailStartDate: (v: string) => void;
  availEndDate: string;
  setAvailEndDate: (v: string) => void;
  availCount: number;
  setAvailCount: (v: number) => void;
  availPrice: number;
  setAvailPrice: (v: number) => void;
  isBlocked: boolean;
  setIsBlocked: (v: boolean) => void;
  onSubmit: (e: FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-6 sm:p-8 space-y-5"
    >
      <div className="border-b border-[var(--rule)] pb-4">
        <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
          Schedule Nightly Availability or Maintenance Blocks
        </h2>
        <p className="text-xs text-[var(--muted)] mt-1">
          Set available room count and nightly pricing for a specific date, or block dates for maintenance.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
        <div>
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Room *</span>
          <HotelSelectDropdown
            ariaLabel="Select room for availability"
            value={targetRoomId}
            options={roomOptions}
            placeholder="Select a room"
            onChange={onSelectTargetRoom}
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Target Date {availStartDate && availEndDate ? "(or use range)" : "*"}
          </span>
          <EditorialDatePicker
            value={availDate}
            onChange={setAvailDate}
            label="Target Date"
            placeholder="Choose date"
            clearable
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Range Start (optional)
          </span>
          <EditorialDatePicker
            value={availStartDate}
            onChange={setAvailStartDate}
            label="Start Date"
            placeholder="Optional start"
            clearable
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Range End (optional)
          </span>
          <EditorialDatePicker
            value={availEndDate}
            onChange={setAvailEndDate}
            label="End Date"
            placeholder="Optional end"
            minDate={availStartDate || undefined}
            clearable
          />
        </div>

        <label className="block">
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Available Units *
          </span>
          <input
            type="number"
            min={0}
            required
            disabled={isBlocked}
            value={isBlocked ? 0 : availCount}
            onChange={(e) => setAvailCount(parseGuardedNumber(e.target.value, 0))}
            className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none disabled:bg-[var(--panel-gray)] disabled:text-[var(--muted)]"
          />
        </label>

        <label className="block">
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Nightly Rate (EGP) *
          </span>
          <input
            type="number"
            min={0}
            required
            value={availPrice}
            onChange={(e) => setAvailPrice(parseGuardedNumber(e.target.value, 0))}
            className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none"
          />
        </label>

        <div className="sm:col-span-2 flex items-end pb-2">
          <EditorialCheckbox checked={isBlocked} onChange={setIsBlocked}>
            <span className="text-sm font-medium text-[var(--ink)]">
              Block selected date(s) for maintenance
            </span>
          </EditorialCheckbox>
        </div>
      </div>

      <div className="pt-1">
        <button
          type="submit"
          disabled={loading || !targetRoomId}
          className={`h-11 px-7 rounded-full bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-45 ${TACTILE_BUTTON}`}
        >
          {loading ? "Saving…" : isBlocked ? "Block Selected Dates" : "Save Availability"}
        </button>
      </div>
    </form>
  );
}

function AvailabilityEditForm({
  loading,
  record,
  room,
  editAvailCount,
  setEditAvailCount,
  editAvailStartDate,
  setEditAvailStartDate,
  editAvailEndDate,
  setEditAvailEndDate,
  onClose,
  onSubmit,
}: {
  loading: boolean;
  record: RoomAvailabilityRecord;
  room?: HotelRoom;
  editAvailCount: number;
  setEditAvailCount: (v: number) => void;
  editAvailStartDate: string;
  setEditAvailStartDate: (v: string) => void;
  editAvailEndDate: string;
  setEditAvailEndDate: (v: string) => void;
  onClose: () => void;
  onSubmit: (
    e: FormEvent,
    overrides?: { price?: number; isBlocked?: boolean }
  ) => void;
}) {
  const [editPrice, setEditPrice] = useState<number>(
    record.price ?? room?.pricePerNight ?? 0
  );
  const [editIsBlocked, setEditIsBlocked] = useState<boolean>(
    Boolean(record.isBlocked)
  );

  function handleToggleBlocked(nextBlocked: boolean) {
    setEditIsBlocked(nextBlocked);
    if (!nextBlocked && editAvailCount === 0) {
      setEditAvailCount(1);
    }
  }

  return (
    <form
      onSubmit={(e) =>
        onSubmit(e, { price: editPrice, isBlocked: editIsBlocked })
      }
      className="border border-[var(--ink)] bg-[var(--panel-gray)]/35 rounded-none rounded-br-[24px] p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--ink)]">
            Update Schedule Entry — {formatShortIsoDate(record.date)}
          </h3>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            {room
              ? `Room ${room.roomNumber ?? ""} · ${room.type ?? room.roomType ?? room.name ?? ""}`
              : "Selected room"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3.5 rounded-full border border-[var(--rule)] bg-white text-xs font-semibold text-[var(--ink)] cursor-pointer"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Available Units
          </span>
          <input
            type="number"
            min={0}
            required
            disabled={editIsBlocked}
            value={editIsBlocked ? 0 : editAvailCount}
            onChange={(e) => setEditAvailCount(parseGuardedNumber(e.target.value, 0))}
            className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none disabled:bg-[var(--panel-gray)] disabled:text-[var(--muted)]"
          />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Nightly Rate (EGP)
          </span>
          <input
            type="number"
            min={0}
            required
            value={editPrice}
            onChange={(e) => setEditPrice(parseGuardedNumber(e.target.value, 0))}
            className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none"
          />
        </label>
        <div>
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Range Start (optional)
          </span>
          <EditorialDatePicker
            value={editAvailStartDate}
            onChange={setEditAvailStartDate}
            placeholder="Keep date"
            clearable
          />
        </div>
        <div>
          <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
            Range End (optional)
          </span>
          <EditorialDatePicker
            value={editAvailEndDate}
            onChange={setEditAvailEndDate}
            placeholder="Keep date"
            minDate={editAvailStartDate || undefined}
            clearable
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <EditorialCheckbox checked={editIsBlocked} onChange={handleToggleBlocked}>
          <span className="text-sm font-medium text-[var(--ink)]">
            Block date for maintenance
          </span>
        </EditorialCheckbox>

        <button
          type="submit"
          disabled={loading}
          className={`h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-bold cursor-pointer disabled:opacity-45 ${TACTILE_BUTTON}`}
        >
          {loading ? "Updating…" : "Apply Update"}
        </button>
      </div>
    </form>
  );
}

function ScheduleRow({
  rec,
  rm,
  onEdit,
}: {
  rec: RoomAvailabilityRecord;
  rm?: HotelRoom;
  onEdit: () => void;
}) {
  const { formatPrice } = useCurrency();
  const blocked = Boolean(rec.isBlocked);
  const soldOut = !blocked && rec.availableCount <= 0;
  const rate = rec.price ?? rm?.pricePerNight;

  const badgeTone = blocked
    ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]"
    : soldOut
      ? "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--status-hold)]"
      : "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]";

  return (
    <tr className="hover:bg-[var(--panel-gray)]/25 transition-colors">
      <td className="py-3.5 px-6 font-semibold text-[var(--ink)]">
        {rm
          ? `Room ${rm.roomNumber ?? ""} · ${rm.type ?? rm.roomType ?? rm.name ?? ""}`
          : String(rec.roomId).slice(-6)}
      </td>
      <td className="py-3.5 px-4 text-[var(--ink)]">{formatShortIsoDate(rec.date)}</td>
      <td className="py-3.5 px-4 font-medium text-[var(--ink)]">{rec.availableCount}</td>
      <td className="py-3.5 px-4 text-[var(--ink)]">
        {typeof rate === "number" ? formatPrice(rate) : "—"}
      </td>
      <td className="py-3.5 px-4">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}
        >
          {blocked ? "Blocked" : soldOut ? "Booked" : "Available"}
        </span>
      </td>
      <td className="py-3.5 px-6 text-right">
        <button
          type="button"
          onClick={onEdit}
          className="h-8 px-3.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer"
        >
          Edit
        </button>
      </td>
    </tr>
  );
}

function AvailabilityScheduleSection({
  roomById,
  filterRoomOptions,
  filteredCount,
  pagedAvailability,
  availFilterRoomId,
  onFilterRoomChange,
  availFilterStatus,
  onFilterStatusChange,
  onStartEditAvailability,
  safeAvailPage,
  totalAvailPages,
  onPageChange,
}: {
  roomById: Map<string, HotelRoom>;
  filterRoomOptions: VoyaSelectOption[];
  filteredCount: number;
  pagedAvailability: RoomAvailabilityRecord[];
  availFilterRoomId: string;
  onFilterRoomChange: (id: string) => void;
  availFilterStatus: "all" | "available" | "blocked";
  onFilterStatusChange: (status: "all" | "available" | "blocked") => void;
  onStartEditAvailability: (rec: RoomAvailabilityRecord) => void;
  safeAvailPage: number;
  totalAvailPages: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <section className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] overflow-hidden">
      <div className="p-6 border-b border-[var(--rule)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--ink)]">Availability Schedule</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
            Showing {filteredCount} scheduled room-nights
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-56">
            <HotelSelectDropdown
              ariaLabel="Filter schedule by room"
              value={availFilterRoomId}
              options={filterRoomOptions}
              onChange={onFilterRoomChange}
            />
          </div>

          <div className="inline-flex items-center border border-[var(--rule)] bg-white p-1 rounded-full">
            {(
              [
                ["all", "All"],
                ["available", "Open"],
                ["blocked", "Blocked / Full"],
              ] as const
            ).map(([key, label]) => {
              const active = availFilterStatus === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onFilterStatusChange(key)}
                  className={`relative h-8 px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "text-white"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {active && (
                    <SlidingTabIndicator
                      layoutId="hotel-avail-status-pill"
                      className="rounded-full bg-[var(--ink)]"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {pagedAvailability.length === 0 ? (
        <div className="p-10 text-center text-sm text-[var(--muted)]">
          No availability entries match the current filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse tabular-nums">
            <caption className="sr-only">Nightly room availability schedule</caption>
            <thead>
              <tr className="border-b border-[var(--rule)] bg-[var(--panel-gray)]/40 text-left text-xs font-semibold text-[var(--muted)]">
                <th scope="col" className="py-3.5 px-6">Room</th>
                <th scope="col" className="py-3.5 px-4">Date</th>
                <th scope="col" className="py-3.5 px-4">Units Open</th>
                <th scope="col" className="py-3.5 px-4">Nightly Rate</th>
                <th scope="col" className="py-3.5 px-4">Status</th>
                <th scope="col" className="py-3.5 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {pagedAvailability.map((rec) => (
                <ScheduleRow
                  key={rec._id}
                  rec={rec}
                  rm={roomById.get(String(rec.roomId))}
                  onEdit={() => onStartEditAvailability(rec)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalAvailPages > 1 && (
        <div className="px-6 py-4 border-t border-[var(--rule)] flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
          <span>
            Page {safeAvailPage} of {totalAvailPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeAvailPage <= 1}
              onClick={() => onPageChange(Math.max(1, safeAvailPage - 1))}
              className="h-8 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] font-semibold disabled:opacity-35 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safeAvailPage >= totalAvailPages}
              onClick={() => onPageChange(Math.min(totalAvailPages, safeAvailPage + 1))}
              className="h-8 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] font-semibold disabled:opacity-35 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function HotelModeratorAvailabilityTab(props: HotelModeratorAvailabilityTabProps) {
  const editingRoom = props.editingAvailRecord
    ? props.roomById.get(String(props.editingAvailRecord.roomId))
    : undefined;

  return (
    <div className="space-y-8">
      <AvailabilityCreateForm
        loading={props.loading}
        roomOptions={props.roomOptions}
        targetRoomId={props.targetRoomId}
        onSelectTargetRoom={props.onSelectTargetRoom}
        availDate={props.availDate}
        setAvailDate={props.setAvailDate}
        availStartDate={props.availStartDate}
        setAvailStartDate={props.setAvailStartDate}
        availEndDate={props.availEndDate}
        setAvailEndDate={props.setAvailEndDate}
        availCount={props.availCount}
        setAvailCount={props.setAvailCount}
        availPrice={props.availPrice}
        setAvailPrice={props.setAvailPrice}
        isBlocked={props.isBlocked}
        setIsBlocked={props.setIsBlocked}
        onSubmit={props.onCreateAvailability}
      />

      {props.editingAvailRecord && (
        <AvailabilityEditForm
          key={props.editingAvailRecord._id}
          loading={props.loading}
          record={props.editingAvailRecord}
          room={editingRoom}
          editAvailCount={props.editAvailCount}
          setEditAvailCount={props.setEditAvailCount}
          editAvailStartDate={props.editAvailStartDate}
          setEditAvailStartDate={props.setEditAvailStartDate}
          editAvailEndDate={props.editAvailEndDate}
          setEditAvailEndDate={props.setEditAvailEndDate}
          onClose={() => props.setEditingAvailRecord(null)}
          onSubmit={props.onSaveAvailabilityEdit}
        />
      )}

      <AvailabilityScheduleSection
        roomById={props.roomById}
        filterRoomOptions={props.filterRoomOptions}
        filteredCount={props.filteredCount}
        pagedAvailability={props.pagedAvailability}
        availFilterRoomId={props.availFilterRoomId}
        onFilterRoomChange={props.onFilterRoomChange}
        availFilterStatus={props.availFilterStatus}
        onFilterStatusChange={props.onFilterStatusChange}
        onStartEditAvailability={props.onStartEditAvailability}
        safeAvailPage={props.safeAvailPage}
        totalAvailPages={props.totalAvailPages}
        onPageChange={props.onPageChange}
      />
    </div>
  );
}
