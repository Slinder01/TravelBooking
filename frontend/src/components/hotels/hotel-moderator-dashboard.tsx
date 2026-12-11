"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createHotelClient,
  createRoomAvailabilityClient,
  createRoomClient,
  deleteRoomClient,
  getHotelAvailabilityOverviewClient,
  getHotelDetailsClient,
  getHotelReservationsClient,
  listHotelsClient,
  updateHotelClient,
  updateHotelPoliciesClient,
  updateRoomAvailabilityClient,
  updateRoomClient,
  type CancellationTierInput,
} from "@/lib/hotel-moderator";
import type { HotelItem, HotelRoom } from "@/types/hotels";

export function HotelModeratorDashboard({
  initialHotels = [],
}: {
  initialHotels?: HotelItem[];
}) {
  const [hotels, setHotels] = useState<HotelItem[]>(initialHotels);
  const [selectedHotelId, setSelectedHotelId] = useState<string>(
    initialHotels[0]?._id ?? ""
  );
  const [selectedHotel, setSelectedHotel] = useState<HotelItem | null>(
    initialHotels[0] ?? null
  );
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Hotel profile form state (HTL-01)
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [checkInTime, setCheckInTime] = useState("15:00");
  const [checkOutTime, setCheckOutTime] = useState("11:00");
  const [imagesText, setImagesText] = useState("");

  // Cancellation policy tiers (HTL-09, HTL-10)
  const [tiers, setTiers] = useState<CancellationTierInput[]>([
    { daysBeforeCheckIn: 7, refundPercentage: 100 },
    { daysBeforeCheckIn: 2, refundPercentage: 50 },
    { daysBeforeCheckIn: 0, refundPercentage: 0 },
  ]);

  // Room form state (HTL-03, HTL-05)
  const [roomNumber, setRoomNumber] = useState("");
  const [roomType, setRoomType] = useState("");
  const [beds, setBeds] = useState(2);
  const [maxOccupancy, setMaxOccupancy] = useState(2);
  const [pricePerNight, setPricePerNight] = useState(120);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);

  // Room availability & blocked dates state (HTL-04, HTL-05, HTL-06, HTL-08)
  const [targetRoomId, setTargetRoomId] = useState("");
  const [availDate, setAvailDate] = useState("");
  const [availStartDate, setAvailStartDate] = useState("");
  const [availEndDate, setAvailEndDate] = useState("");
  const [availCount, setAvailCount] = useState(3);
  const [availPrice, setAvailPrice] = useState(120);
  const [isBlocked, setIsBlocked] = useState(false);
  const [availabilityIdToPatch, setAvailabilityIdToPatch] = useState("");
  const [availabilityOverview, setAvailabilityOverview] = useState<unknown>(null);

  // Reservations list (HTL-22)
  const [reservations, setReservations] = useState<unknown[]>([]);

  const hydrateHotelForm = useCallback((hotel: HotelItem | null) => {
    setSelectedHotel(hotel);
    if (!hotel) return;
    setName(hotel.name ?? "");
    setCity(hotel.city ?? "");
    setCountry(hotel.country ?? "");
    setAddress(hotel.address ?? "");
    setDescription(hotel.description ?? "");
    setCheckInTime(hotel.policies?.checkInTime ?? "15:00");
    setCheckOutTime(hotel.policies?.checkOutTime ?? "11:00");
    setImagesText((hotel.images ?? []).join(", "));
    const firstRoomId = hotel.rooms?.[0]?._id ?? "";
    setTargetRoomId((prev) => prev || firstRoomId);
  }, []);

  const refreshSelectedHotelData = useCallback(
    async (hotelId: string) => {
      if (!hotelId) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const [detail, overview, resList] = await Promise.all([
          getHotelDetailsClient(hotelId).catch(() => null),
          getHotelAvailabilityOverviewClient(hotelId).catch(() => null),
          getHotelReservationsClient(hotelId).catch(() => []),
        ]);
        if (detail) {
          hydrateHotelForm(detail);
        }
        setAvailabilityOverview(overview);
        setReservations(Array.isArray(resList) ? resList : []);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load hotel data."
        );
      } finally {
        setLoading(false);
      }
    },
    [hydrateHotelForm]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list =
          initialHotels.length > 0 ? initialHotels : await listHotelsClient();
        if (!active) return;
        setHotels(list);
        const activeId = selectedHotelId || list[0]?._id || "";
        if (activeId) {
          setSelectedHotelId(activeId);
          await refreshSelectedHotelData(activeId);
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Could not load hotels."
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [initialHotels, refreshSelectedHotelData, selectedHotelId]);

  async function handleSaveHotel(e: FormEvent, asNew: boolean) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setLoading(true);
    const images = imagesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      name: name.trim(),
      city: city.trim(),
      country: country.trim(),
      address: address.trim(),
      description: description.trim(),
      checkInTime: checkInTime.trim(),
      checkOutTime: checkOutTime.trim(),
      ...(images.length > 0 ? { images } : {}),
    };
    try {
      if (asNew || !selectedHotelId) {
        const created = await createHotelClient(payload);
        setHotels((prev) => [created, ...prev]);
        setSelectedHotelId(created._id);
        hydrateHotelForm(created);
        setFeedback(`Created hotel "${created.name}".`);
        await refreshSelectedHotelData(created._id);
      } else {
        const updated = await updateHotelClient(selectedHotelId, payload);
        setHotels((prev) =>
          prev.map((h) => (h._id === selectedHotelId ? { ...h, ...updated } : h))
        );
        setFeedback("Updated hotel profile.");
        await refreshSelectedHotelData(selectedHotelId);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save hotel profile."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSavePolicies(e: FormEvent) {
    e.preventDefault();
    if (!selectedHotelId) return;
    setErrorMsg(null);
    setFeedback(null);
    setLoading(true);
    try {
      await updateHotelPoliciesClient(selectedHotelId, {
        checkInTime: checkInTime.trim(),
        checkOutTime: checkOutTime.trim(),
        cancellationTiers: tiers,
      });
      setFeedback("Saved check-in/out times and cancellation tiers.");
      await refreshSelectedHotelData(selectedHotelId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update policies."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleRoomSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedHotelId) return;
    setErrorMsg(null);
    setFeedback(null);
    setLoading(true);
    const payload = {
      roomNumber: roomNumber.trim(),
      type: roomType.trim(),
      beds: Number(beds),
      maxOccupancy: Number(maxOccupancy),
      pricePerNight: Number(pricePerNight),
    };
    try {
      if (editingRoomId) {
        await updateRoomClient(selectedHotelId, editingRoomId, payload);
        setFeedback("Updated room.");
        setEditingRoomId(null);
      } else {
        await createRoomClient(selectedHotelId, payload);
        setFeedback("Added room.");
      }
      setRoomNumber("");
      setRoomType("");
      await refreshSelectedHotelData(selectedHotelId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save room."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteRoom(roomId: string) {
    if (!selectedHotelId) return;
    if (!window.confirm("Delete this room? This is rejected if active reservations exist.")) {
      return;
    }
    setErrorMsg(null);
    setFeedback(null);
    setLoading(true);
    try {
      await deleteRoomClient(selectedHotelId, roomId);
      setFeedback("Deleted room.");
      await refreshSelectedHotelData(selectedHotelId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not delete room."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateAvailability(e: FormEvent) {
    e.preventDefault();
    if (!selectedHotelId || !targetRoomId) {
      setErrorMsg("Select a room first.");
      return;
    }
    setErrorMsg(null);
    setFeedback(null);
    setLoading(true);
    try {
      await createRoomAvailabilityClient(selectedHotelId, targetRoomId, {
        date: availDate,
        ...(availStartDate ? { startDate: availStartDate } : {}),
        ...(availEndDate ? { endDate: availEndDate } : {}),
        availableCount: Number(availCount),
        price: Number(availPrice),
        isBlocked,
      });
      setFeedback("Saved room availability / block entry.");
      await refreshSelectedHotelData(selectedHotelId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save availability."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handlePatchAvailability(e: FormEvent) {
    e.preventDefault();
    if (!selectedHotelId || !targetRoomId || !availabilityIdToPatch.trim()) {
      setErrorMsg("Select a room and enter the availability record ID.");
      return;
    }
    setErrorMsg(null);
    setFeedback(null);
    setLoading(true);
    try {
      await updateRoomAvailabilityClient(
        selectedHotelId,
        targetRoomId,
        availabilityIdToPatch.trim(),
        {
          ...(availStartDate ? { startDate: availStartDate } : {}),
          ...(availEndDate ? { endDate: availEndDate } : {}),
          availableCount: Number(availCount),
        }
      );
      setFeedback("Updated room availability / blocked dates.");
      await refreshSelectedHotelData(selectedHotelId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update availability."
      );
    } finally {
      setLoading(false);
    }
  }

  const rooms: HotelRoom[] = selectedHotel?.rooms ?? [];

  return (
    <div className="space-y-8">
      <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-5 flex flex-wrap items-center justify-between gap-4">
        <label className="flex flex-col gap-1 text-sm min-w-[260px]">
          <span>Active Hotel</span>
          <select
            value={selectedHotelId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedHotelId(id);
              setEditingRoomId(null);
              refreshSelectedHotelData(id);
            }}
            className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none"
          >
            <option value="">-- New Hotel Profile --</option>
            {hotels.map((h) => (
              <option key={h._id} value={h._id}>
                {h.name} ({h.city ?? "No city"})
              </option>
            ))}
          </select>
        </label>
        <div className="text-xs text-[var(--muted)] tabular-nums">
          {loading ? "Syncing with backend..." : "Ready"}
        </div>
      </div>

      {errorMsg && (
        <div className="border border-red-600 p-4 text-sm text-red-600" role="alert">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-4 text-sm">
          {feedback}
        </div>
      )}

      {/* Hotel Profile (HTL-01) */}
      <form
        onSubmit={(e) => handleSaveHotel(e, false)}
        className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 space-y-4"
      >
        <h2 className="text-xl font-normal">Hotel Profile (HTL-01)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="flex flex-col gap-1">
            <span>Hotel Name *</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>City *</span>
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Country *</span>
            <input
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span>Address *</span>
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Image URLs (comma-separated)</span>
            <input
              value={imagesText}
              onChange={(e) => setImagesText(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Check-in Time *</span>
            <input
              required
              value={checkInTime}
              onChange={(e) => setCheckInTime(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Check-out Time *</span>
            <input
              required
              value={checkOutTime}
              onChange={(e) => setCheckOutTime(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-3">
            <span>Description *</span>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="border border-[var(--rule)] bg-transparent p-3"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          {selectedHotelId && (
            <button
              type="submit"
              disabled={loading}
              className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer"
            >
              Update Selected Hotel
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={(e) => handleSaveHotel(e, true)}
            className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer"
          >
            Create New Hotel
          </button>
        </div>
      </form>

      {/* Policies & Cancellation Tiers (HTL-09, HTL-10) */}
      {selectedHotelId && (
        <form
          onSubmit={handleSavePolicies}
          className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 space-y-4"
        >
          <h2 className="text-xl font-normal">
            Check-In/Out & Cancellation Tiers (HTL-09, HTL-10)
          </h2>
          <div className="space-y-2 text-sm">
            {tiers.map((tier, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2">
                  <span>Days before check-in:</span>
                  <input
                    type="number"
                    min={0}
                    value={tier.daysBeforeCheckIn}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTiers((prev) =>
                        prev.map((t, i) =>
                          i === idx ? { ...t, daysBeforeCheckIn: val } : t
                        )
                      );
                    }}
                    className="border border-[var(--rule)] bg-transparent px-2 py-1 w-24 tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>Refund %:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={tier.refundPercentage}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTiers((prev) =>
                        prev.map((t, i) =>
                          i === idx ? { ...t, refundPercentage: val } : t
                        )
                      );
                    }}
                    className="border border-[var(--rule)] bg-transparent px-2 py-1 w-24 tabular-nums"
                  />
                </label>
              </div>
            ))}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer"
          >
            Save Policies
          </button>
        </form>
      )}

      {/* Rooms CRUD (HTL-03, HTL-05, HTL-06) */}
      {selectedHotelId && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 space-y-4">
          <h2 className="text-xl font-normal">Rooms (HTL-03, HTL-05, HTL-06)</h2>
          <form
            onSubmit={handleRoomSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm"
          >
            <input
              required
              placeholder="Room Number (e.g. 101)"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
            <input
              required
              placeholder="Type (e.g. Deluxe Double)"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value)}
              className="border border-[var(--rule)] bg-transparent px-3 py-2"
            />
            <input
              type="number"
              min={1}
              required
              placeholder="Beds"
              value={beds}
              onChange={(e) => setBeds(Number(e.target.value))}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
            />
            <input
              type="number"
              min={1}
              required
              placeholder="Max Occupancy"
              value={maxOccupancy}
              onChange={(e) => setMaxOccupancy(Number(e.target.value))}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
            />
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              placeholder="Price / Night"
              value={pricePerNight}
              onChange={(e) => setPricePerNight(Number(e.target.value))}
              className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
            />
            <div className="sm:col-span-2 lg:col-span-5 flex gap-3">
              <button
                type="submit"
                disabled={loading}
                className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer"
              >
                {editingRoomId ? "Update Room" : "Add Room"}
              </button>
              {editingRoomId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoomId(null);
                    setRoomNumber("");
                    setRoomType("");
                  }}
                  className="border border-[var(--rule)] px-4 py-2 text-sm rounded-full cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          {rooms.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-sm border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--rule)] text-left">
                    <th className="py-2 pr-4">Room</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Max Guests</th>
                    <th className="py-2 pr-4">Rate</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((r) => (
                    <tr key={r._id} className="border-b border-[var(--rule)]">
                      <td className="py-2 pr-4">{r.name ?? r._id}</td>
                      <td className="py-2 pr-4">{r.roomType ?? "-"}</td>
                      <td className="py-2 pr-4">
                        {r.maxOccupancy ?? r.capacity ?? "-"}
                      </td>
                      <td className="py-2 pr-4">${r.pricePerNight}</td>
                      <td className="py-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoomId(r._id);
                            setRoomNumber(r.name ?? "");
                            setRoomType(r.roomType ?? "");
                            setMaxOccupancy(r.maxOccupancy ?? r.capacity ?? 2);
                            setPricePerNight(r.pricePerNight);
                          }}
                          className="border border-[var(--rule)] px-3 py-1 text-xs rounded-full cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(r._id)}
                          className="border border-[var(--rule)] px-3 py-1 text-xs rounded-full cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Room Availability, Blocked Dates & Overview (HTL-04, HTL-05, HTL-06, HTL-08) */}
      {selectedHotelId && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 space-y-4">
          <h2 className="text-xl font-normal">
            Room Availability & Blocked Dates (HTL-04, HTL-05, HTL-06, HTL-08)
          </h2>
          <form
            onSubmit={handleCreateAvailability}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm"
          >
            <label className="flex flex-col gap-1">
              <span>Room</span>
              <select
                value={targetRoomId}
                onChange={(e) => setTargetRoomId(e.target.value)}
                className="border border-[var(--rule)] bg-transparent px-3 py-2"
              >
                <option value="">Select room</option>
                {rooms.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.name ?? r.roomType ?? r._id}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>Date *</span>
              <input
                type="date"
                required
                value={availDate}
                onChange={(e) => setAvailDate(e.target.value)}
                className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Start Date</span>
              <input
                type="date"
                value={availStartDate}
                onChange={(e) => setAvailStartDate(e.target.value)}
                className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>End Date</span>
              <input
                type="date"
                value={availEndDate}
                onChange={(e) => setAvailEndDate(e.target.value)}
                className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Available Count</span>
              <input
                type="number"
                min={0}
                required
                value={availCount}
                onChange={(e) => setAvailCount(Number(e.target.value))}
                className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Nightly Price</span>
              <input
                type="number"
                min={0}
                required
                value={availPrice}
                onChange={(e) => setAvailPrice(Number(e.target.value))}
                className="border border-[var(--rule)] bg-transparent px-3 py-2 tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 pt-6">
              <input
                type="checkbox"
                checked={isBlocked}
                onChange={(e) => setIsBlocked(e.target.checked)}
              />
              <span>Block dates (HTL-06)</span>
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={loading}
                className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer"
              >
                Save Availability
              </button>
            </div>
          </form>

          <form
            onSubmit={handlePatchAvailability}
            className="flex flex-wrap items-end gap-3 pt-2 border-t border-[var(--rule)] text-sm"
          >
            <label className="flex flex-col gap-1">
              <span>Existing Availability ID (PATCH)</span>
              <input
                placeholder="availabilityId"
                value={availabilityIdToPatch}
                onChange={(e) => setAvailabilityIdToPatch(e.target.value)}
                className="border border-[var(--rule)] bg-transparent px-3 py-2"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="border border-[var(--rule)] px-4 py-2 text-xs rounded-full cursor-pointer"
            >
              Update Availability Record
            </button>
          </form>

          {availabilityOverview !== null && (
            <pre className="text-xs overflow-x-auto border border-[var(--rule)] p-3 bg-transparent">
              {JSON.stringify(availabilityOverview, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* Hotel Reservations (HTL-22) */}
      {selectedHotelId && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 space-y-3">
          <h2 className="text-xl font-normal">Hotel Reservations (HTL-22)</h2>
          {reservations.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              No reservations returned for this hotel.
            </p>
          ) : (
            <pre className="text-xs overflow-x-auto border border-[var(--rule)] p-3 bg-transparent">
              {JSON.stringify(reservations, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}