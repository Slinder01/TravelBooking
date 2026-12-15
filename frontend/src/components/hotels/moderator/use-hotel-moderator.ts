"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCurrency } from "@/components/providers/currency-provider";
import {
  createHotelClient,
  createRoomAvailabilityClient,
  createRoomClient,
  getHotelAvailabilityOverviewClient,
  getHotelDetailsClient,
  getHotelReservationsClient,
  listHotelsClient,
  removeHotelPhotoClient,
  updateHotelClient,
  updateHotelPoliciesClient,
  updateRoomAvailabilityClient,
  updateRoomClient,
  uploadHotelPhotoClient,
  type HotelReservationRecord,
  type RoomAvailabilityRecord,
} from "@/lib/hotel-moderator";
import {
  deleteReviewReplyClient,
  fetchHotelReviewsClient,
  replyToReviewClient,
  updateReviewReplyClient,
} from "@/lib/reviews";
import type { HotelItem, HotelRoom } from "@/types/hotels";
import type { HotelReview } from "@/types/reviews";
import {
  AVAILABILITY_PAGE_SIZE,
  type CancellationTierRow,
  type StudioTab,
} from "./hotel-moderator-shared";

function resolveInitialHotelId(initialHotels: HotelItem[], assignedHotelId?: string): string {
  if (assignedHotelId && initialHotels.some((h) => h._id === assignedHotelId)) {
    return assignedHotelId;
  }
  return initialHotels[0]?._id ?? "";
}

function mapHotelTiers(hotel: HotelItem): CancellationTierRow[] | null {
  if (!hotel.policies?.cancellationTiers?.length) return null;
  return hotel.policies.cancellationTiers.map((t, idx) => ({
    id: `tier-hydrated-${idx + 1}`,
    daysBeforeCheckIn:
      t.daysBeforeCheckIn ?? t.daysBefore ?? Math.round((t.hoursBefore ?? 0) / 24),
    refundPercentage: t.refundPercentage,
  }));
}

async function fetchHotelWorkspaceData(hotelId: string) {
  const [detail, overview, resList, reviewList] = await Promise.all([
    getHotelDetailsClient(hotelId).catch(() => null),
    getHotelAvailabilityOverviewClient(hotelId).catch(() => [] as RoomAvailabilityRecord[]),
    getHotelReservationsClient(hotelId).catch(() => [] as HotelReservationRecord[]),
    fetchHotelReviewsClient(hotelId).catch(() => [] as HotelReview[]),
  ]);
  const sortedAvail = (Array.isArray(overview) ? overview : []).sort((a, b) =>
    (a.date || "").localeCompare(b.date || "")
  );
  return {
    detail,
    sortedAvail,
    reservations: Array.isArray(resList) ? resList : [],
    reviews: Array.isArray(reviewList) ? reviewList : [],
  };
}

export function useHotelModeratorDashboard(
  initialHotels: HotelItem[],
  assignedHotelId?: string,
  currentUserRole?: string
) {
  const { formatPrice } = useCurrency();
  const tierIdSeq = useRef(3);
  const initialSelected = useMemo(
    () => resolveInitialHotelId(initialHotels, assignedHotelId),
    [assignedHotelId, initialHotels]
  );

  const [activeTab, setActiveTab] = useState<StudioTab>("profile");
  const [hotels, setHotels] = useState<HotelItem[]>(initialHotels);
  const [selectedHotelId, setSelectedHotelId] = useState<string>(initialSelected);
  const [selectedHotel, setSelectedHotel] = useState<HotelItem | null>(
    () => initialHotels.find((h) => h._id === initialSelected) ?? initialHotels[0] ?? null
  );
  const [loading, setLoading] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [checkInTime, setCheckInTime] = useState("14:00");
  const [checkOutTime, setCheckOutTime] = useState("12:00");
  const [imagesText, setImagesText] = useState("");
  const [tiers, setTiers] = useState<CancellationTierRow[]>([
    { id: "tier-1", daysBeforeCheckIn: 7, refundPercentage: 100 },
    { id: "tier-2", daysBeforeCheckIn: 3, refundPercentage: 50 },
    { id: "tier-3", daysBeforeCheckIn: 1, refundPercentage: 20 },
  ]);

  const [roomNumber, setRoomNumber] = useState("");
  const [roomType, setRoomType] = useState("");
  const [beds, setBeds] = useState(1);
  const [maxOccupancy, setMaxOccupancy] = useState(2);
  const [pricePerNight, setPricePerNight] = useState(1000);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);

  const [targetRoomId, setTargetRoomId] = useState("");
  const [availDate, setAvailDate] = useState("");
  const [availStartDate, setAvailStartDate] = useState("");
  const [availEndDate, setAvailEndDate] = useState("");
  const [availCount, setAvailCount] = useState(1);
  const [availPrice, setAvailPrice] = useState(1000);
  const [isBlocked, setIsBlocked] = useState(false);
  const [availabilityRecords, setAvailabilityRecords] = useState<RoomAvailabilityRecord[]>([]);
  const [availFilterRoomId, setAvailFilterRoomId] = useState("");
  const [availFilterStatus, setAvailFilterStatus] = useState<"all" | "available" | "blocked">("all");
  const [availPage, setAvailPage] = useState(1);
  const [editingAvailRecord, setEditingAvailRecord] = useState<RoomAvailabilityRecord | null>(null);
  const [editAvailCount, setEditAvailCount] = useState(1);
  const [editAvailStartDate, setEditAvailStartDate] = useState("");
  const [editAvailEndDate, setEditAvailEndDate] = useState("");

  const [reservations, setReservations] = useState<HotelReservationRecord[]>([]);
  const [reservationFilter, setReservationFilter] = useState<string>("all");
  const [reviews, setReviews] = useState<HotelReview[]>([]);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);

  const hydrateHotelForm = useCallback((hotel: HotelItem | null) => {
    setSelectedHotel(hotel);
    if (!hotel) {
      setName("");
      setCity("");
      setCountry("");
      setAddress("");
      setDescription("");
      setCheckInTime("14:00");
      setCheckOutTime("12:00");
      setImagesText("");
      setTargetRoomId("");
      return;
    }
    setName(hotel.name ?? "");
    setCity(hotel.city ?? "");
    setCountry(hotel.country ?? "");
    setAddress(hotel.address ?? "");
    setDescription(hotel.description ?? "");
    setCheckInTime(hotel.policies?.checkInTime ?? hotel.checkInTime ?? "14:00");
    setCheckOutTime(hotel.policies?.checkOutTime ?? hotel.checkOutTime ?? "12:00");
    setImagesText((hotel.images ?? []).join(", "));

    const hydratedTiers = mapHotelTiers(hotel);
    if (hydratedTiers) setTiers(hydratedTiers);

    const firstRoom = hotel.rooms?.[0];
    setTargetRoomId((prev) =>
      hotel.rooms?.some((r) => r._id === prev) ? prev : firstRoom?._id ?? ""
    );
    if (firstRoom?.pricePerNight) setAvailPrice(firstRoom.pricePerNight);
  }, []);

  const refreshSelectedHotelData = useCallback(
    async (hotelId: string) => {
      if (!hotelId) {
        hydrateHotelForm(null);
        setAvailabilityRecords([]);
        setReservations([]);
        setReviews([]);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchHotelWorkspaceData(hotelId);
        if (data.detail) hydrateHotelForm(data.detail);
        setAvailabilityRecords(data.sortedAvail);
        setReservations(data.reservations);
        setReviews(data.reviews);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Unable to load property details.");
      } finally {
        setLoading(false);
      }
    },
    [hydrateHotelForm]
  );

  useEffect(() => {
    if (initialHotels.length > 0 || currentUserRole !== "ADMINISTRATOR") return;
    let active = true;
    listHotelsClient()
      .then((list) => {
        if (!active) return;
        setHotels(list);
        if (!selectedHotelId && list[0]?._id) {
          setSelectedHotelId(resolveInitialHotelId(list, assignedHotelId));
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Unable to load properties.");
      });
    return () => {
      active = false;
    };
  }, [initialHotels.length, assignedHotelId, selectedHotelId, currentUserRole]);

  useEffect(() => {
    if (!selectedHotelId) return;
    let cancelled = false;
    fetchHotelWorkspaceData(selectedHotelId)
      .then((data) => {
        if (cancelled) return;
        if (data.detail) hydrateHotelForm(data.detail);
        setAvailabilityRecords(data.sortedAvail);
        setReservations(data.reservations);
        setReviews(data.reviews);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Unable to load property details.");
      })
      .finally(() => {
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedHotelId, hydrateHotelForm]);

  const addCancellationTier = useCallback(() => {
    tierIdSeq.current += 1;
    const nextId = `tier-${tierIdSeq.current}`;
    setTiers((prev) => [
      ...prev,
      { id: nextId, daysBeforeCheckIn: 0, refundPercentage: 0 },
    ]);
  }, []);

  const selectHotel = useCallback(
    (id: string) => {
      setSelectedHotelId(id);
      setEditingRoomId(null);
      setConfirmDeleteRoomId(null);
      setEditingAvailRecord(null);
      setAvailFilterRoomId("");
      setAvailPage(1);
      if (!id) {
        setActiveTab("profile");
        hydrateHotelForm(null);
        setAvailabilityRecords([]);
        setReservations([]);
        setReviews([]);
      } else {
        setLoading(true);
        setErrorMsg(null);
      }
    },
    [hydrateHotelForm]
  );

  const rooms: HotelRoom[] = useMemo(() => selectedHotel?.rooms ?? [], [selectedHotel]);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r._id, r])), [rooms]);
  const previewImages = useMemo(
    () =>
      imagesText
        .split(",")
        .map((s) => s.trim())
        .filter((url) => url.startsWith("https://") || url.startsWith("http://") || url.startsWith("/")),
    [imagesText]
  );

  const openDatesCount = useMemo(
    () => availabilityRecords.filter((r) => !r.isBlocked && r.availableCount > 0).length,
    [availabilityRecords]
  );
  const blockedDatesCount = useMemo(
    () => availabilityRecords.filter((r) => r.isBlocked || r.availableCount === 0).length,
    [availabilityRecords]
  );

  const filteredAvailability = useMemo(
    () =>
      availabilityRecords.filter((rec) => {
        if (availFilterRoomId && String(rec.roomId) !== availFilterRoomId) return false;
        if (availFilterStatus === "blocked" && !rec.isBlocked && rec.availableCount > 0) return false;
        if (availFilterStatus === "available" && (rec.isBlocked || rec.availableCount <= 0)) return false;
        return true;
      }),
    [availabilityRecords, availFilterRoomId, availFilterStatus]
  );

  const totalAvailPages = Math.max(1, Math.ceil(filteredAvailability.length / AVAILABILITY_PAGE_SIZE));
  const safeAvailPage = Math.min(availPage, totalAvailPages);
  const pagedAvailability = filteredAvailability.slice(
    (safeAvailPage - 1) * AVAILABILITY_PAGE_SIZE,
    safeAvailPage * AVAILABILITY_PAGE_SIZE
  );
  const filteredReservations = useMemo(
    () =>
      reservationFilter === "all"
        ? reservations
        : reservations.filter((r) => r.status.toUpperCase() === reservationFilter),
    [reservations, reservationFilter]
  );

  async function runAction(fn: () => Promise<void>, fallbackError: string) {
    setErrorMsg(null);
    setLoading(true);
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : fallbackError;
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleSaveHotel(e: FormEvent, asNew: boolean) {
    e.preventDefault();
    const images = imagesText.split(",").map((s) => s.trim()).filter(Boolean);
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
    void runAction(async () => {
      if (asNew || !selectedHotelId) {
        const created = await createHotelClient(payload);
        setHotels((prev) => [created, ...prev]);
        setSelectedHotelId(created._id);
        toast.success(`Created "${created.name}"`);
      } else {
        const updated = await updateHotelClient(selectedHotelId, payload);
        setHotels((prev) => prev.map((h) => (h._id === selectedHotelId ? { ...h, ...updated } : h)));
        toast.success("Property profile saved");
        await refreshSelectedHotelData(selectedHotelId);
      }
    }, "Could not save property profile.");
  }

  function handleSavePolicies(e: FormEvent) {
    e.preventDefault();
    if (!selectedHotelId) return;
    void runAction(async () => {
      await updateHotelPoliciesClient(selectedHotelId, {
        checkInTime: checkInTime.trim(),
        checkOutTime: checkOutTime.trim(),
        cancellationTiers: tiers.map(({ daysBeforeCheckIn, refundPercentage }) => ({
          daysBeforeCheckIn,
          refundPercentage,
        })),
      });
      toast.success("Stay and cancellation policies updated");
      await refreshSelectedHotelData(selectedHotelId);
    }, "Could not update policies.");
  }

  async function handleUploadPhoto(file: File) {
    if (!selectedHotelId) return;
    const allowedTypes = ["image/jpeg", "image/png"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Please select a JPG or PNG image");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be 5 MB or smaller");
      return;
    }
    if (previewImages.length >= 5) {
      toast.error("Maximum of 5 photos per property reached");
      return;
    }
    setIsUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const updated = await uploadHotelPhotoClient(selectedHotelId, file);
      const nextImages = updated.images ?? [];
      setImagesText(nextImages.join(", "));
      setSelectedHotel((prev) => (prev ? { ...prev, images: nextImages } : prev));
      setHotels((prev) =>
        prev.map((h) => (h._id === selectedHotelId ? { ...h, images: nextImages } : h))
      );
      toast.success("Property photo uploaded");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not upload photo.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsUploadingPhoto(false);
    }
  }

  async function handleRemovePhoto(url: string) {
    if (!selectedHotelId) return;
    setIsUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const updated = await removeHotelPhotoClient(selectedHotelId, url);
      const nextImages = updated.images ?? [];
      setImagesText(nextImages.join(", "));
      setSelectedHotel((prev) => (prev ? { ...prev, images: nextImages } : prev));
      setHotels((prev) =>
        prev.map((h) => (h._id === selectedHotelId ? { ...h, images: nextImages } : h))
      );
      toast.success("Property photo removed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not remove photo.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsUploadingPhoto(false);
    }
  }

  function handleRoomSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedHotelId) return;
    const payload = {
      roomNumber: roomNumber.trim(),
      type: roomType.trim(),
      beds: Number(beds),
      maxOccupancy: Number(maxOccupancy),
      pricePerNight: Number(pricePerNight),
    };
    void runAction(async () => {
      if (editingRoomId) {
        await updateRoomClient(selectedHotelId, editingRoomId, payload);
        toast.success(`Updated room ${payload.roomNumber}`);
        setEditingRoomId(null);
      } else {
        await createRoomClient(selectedHotelId, payload);
        toast.success(`Added room ${payload.roomNumber}`);
      }
      setRoomNumber("");
      setRoomType("");
      setBeds(1);
      setMaxOccupancy(2);
      setPricePerNight(1000);
      await refreshSelectedHotelData(selectedHotelId);
    }, "Could not save room.");
  }

  function handleCreateAvailability(e: FormEvent) {
    e.preventDefault();
    const hasRange = Boolean(availStartDate && availEndDate);
    const hasPartialRange = Boolean(availStartDate) !== Boolean(availEndDate);
    if (!selectedHotelId || !targetRoomId) {
      toast.error("Please select a room first.");
      return;
    }
    if (hasPartialRange) {
      toast.error("Provide both Range Start and Range End dates.");
      return;
    }
    if (!availDate && !hasRange) {
      toast.error("Please select a target date or a date range.");
      return;
    }
    void runAction(async () => {
      await createRoomAvailabilityClient(selectedHotelId, targetRoomId, {
        ...(availDate ? { date: availDate } : {}),
        ...(hasRange ? { startDate: availStartDate, endDate: availEndDate } : {}),
        availableCount: isBlocked ? 0 : Number(availCount),
        price: Number(availPrice),
        isBlocked,
      });
      toast.success(isBlocked ? "Dates blocked for maintenance" : "Availability entry saved");
      setAvailDate("");
      setAvailStartDate("");
      setAvailEndDate("");
      setIsBlocked(false);
      await refreshSelectedHotelData(selectedHotelId);
    }, "Could not save availability entry.");
  }

  function handleSaveAvailabilityEdit(
    e: FormEvent,
    overrides?: { price?: number; isBlocked?: boolean }
  ) {
    e.preventDefault();
    if (!selectedHotelId || !editingAvailRecord) return;
    if (Boolean(editAvailStartDate) !== Boolean(editAvailEndDate)) {
      toast.error("Provide both Start Date and End Date to update a range.");
      return;
    }
    const nextBlocked = overrides?.isBlocked;
    const nextCount = nextBlocked ? 0 : Number(editAvailCount);
    void runAction(async () => {
      await updateRoomAvailabilityClient(
        selectedHotelId,
        String(editingAvailRecord.roomId),
        editingAvailRecord._id,
        {
          ...(editAvailStartDate && editAvailEndDate
            ? { startDate: editAvailStartDate, endDate: editAvailEndDate }
            : {}),
          availableCount: nextCount,
          ...(nextBlocked !== undefined ? { isBlocked: nextBlocked } : {}),
          ...(overrides?.price !== undefined ? { price: Number(overrides.price) } : {}),
        }
      );
      toast.success("Availability updated");
      setEditingAvailRecord(null);
      await refreshSelectedHotelData(selectedHotelId);
    }, "Could not update availability.");
  }

  async function handleCreateReviewReply(reviewId: string, text: string): Promise<boolean> {
    setBusyReviewId(reviewId);
    setErrorMsg(null);
    try {
      const updated = await replyToReviewClient(reviewId, text);
      setReviews((prev) =>
        prev.map((item) =>
          item._id === reviewId
            ? { ...item, moderatorReply: updated.moderatorReply ?? null }
            : item
        )
      );
      toast.success("Hotel response published");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not publish reply.";
      setErrorMsg(msg);
      toast.error(msg);
      return false;
    } finally {
      setBusyReviewId(null);
    }
  }

  async function handleUpdateReviewReply(reviewId: string, text: string): Promise<boolean> {
    setBusyReviewId(reviewId);
    setErrorMsg(null);
    try {
      const updated = await updateReviewReplyClient(reviewId, text);
      setReviews((prev) =>
        prev.map((item) =>
          item._id === reviewId
            ? { ...item, moderatorReply: updated.moderatorReply ?? null }
            : item
        )
      );
      toast.success("Hotel response updated");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update reply.";
      setErrorMsg(msg);
      toast.error(msg);
      return false;
    } finally {
      setBusyReviewId(null);
    }
  }

  async function handleDeleteReviewReply(reviewId: string): Promise<boolean> {
    setBusyReviewId(reviewId);
    setErrorMsg(null);
    try {
      await deleteReviewReplyClient(reviewId);
      setReviews((prev) =>
        prev.map((item) =>
          item._id === reviewId ? { ...item, moderatorReply: null } : item
        )
      );
      toast.success("Hotel response removed");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not remove reply.";
      setErrorMsg(msg);
      toast.error(msg);
      return false;
    } finally {
      setBusyReviewId(null);
    }
  }

  const propertyOptions = useMemo(
    () => [
      ...(currentUserRole === "ADMINISTRATOR"
        ? [{ value: "", label: "Create new property", sublabel: "Start a blank hotel listing" }]
        : []),
      ...hotels.map((h) => ({
        value: h._id,
        label: h.name,
        sublabel: [h.city, h.country].filter(Boolean).join(", ") || "Property",
      })),
    ],
    [hotels, currentUserRole]
  );

  const roomOptions = useMemo(
    () =>
      rooms.map((r) => ({
        value: r._id,
        label: r.roomNumber
          ? `Room ${r.roomNumber} — ${r.type ?? r.roomType ?? "Suite"}`
          : r.name ?? r.roomType ?? "Room",
        sublabel: `${formatPrice(r.pricePerNight)} / night · Max ${r.maxOccupancy ?? r.capacity ?? 2} guests`,
      })),
    [rooms, formatPrice]
  );

  const filterRoomOptions = useMemo(
    () => [{ value: "", label: "All rooms", sublabel: `${rooms.length} room types` }, ...roomOptions],
    [roomOptions, rooms.length]
  );

  return {
    activeTab, setActiveTab, selectedHotelId, setSelectedHotelId, selectedHotel, loading,
    errorMsg, setErrorMsg, name, setName, city, setCity, country, setCountry, address, setAddress,
    description, setDescription, checkInTime, setCheckInTime, checkOutTime, setCheckOutTime,
    imagesText, setImagesText, previewImages, tiers, setTiers, addCancellationTier, selectHotel,
    roomNumber, setRoomNumber, roomType, setRoomType, beds, setBeds, maxOccupancy, setMaxOccupancy,
    pricePerNight, setPricePerNight, editingRoomId, setEditingRoomId,
    confirmDeleteRoomId, setConfirmDeleteRoomId, targetRoomId, setTargetRoomId,
    availDate, setAvailDate, availStartDate, setAvailStartDate, availEndDate, setAvailEndDate,
    availCount, setAvailCount, availPrice, setAvailPrice, isBlocked, setIsBlocked,
    availFilterRoomId, setAvailFilterRoomId, availFilterStatus, setAvailFilterStatus,
    availPage, setAvailPage, editingAvailRecord, setEditingAvailRecord,
    editAvailCount, setEditAvailCount, editAvailStartDate, setEditAvailStartDate,
    editAvailEndDate, setEditAvailEndDate, reservations, reservationFilter, setReservationFilter,
    rooms, roomById, openDatesCount, blockedDatesCount, filteredAvailability,
    safeAvailPage, totalAvailPages, pagedAvailability, filteredReservations,
    propertyOptions, roomOptions, filterRoomOptions,
    refreshSelectedHotelData, runAction, handleSaveHotel, handleSavePolicies,
    isUploadingPhoto, handleUploadPhoto, handleRemovePhoto,
    handleRoomSubmit, handleCreateAvailability, handleSaveAvailabilityEdit,
    reviews, busyReviewId,
    handleCreateReviewReply, handleUpdateReviewReply, handleDeleteReviewReply,
  };
}
