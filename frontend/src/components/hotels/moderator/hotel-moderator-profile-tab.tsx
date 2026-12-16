"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import { EditorialNumberInput } from "@/components/ui/editorial-number-input";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import type { HotelItem } from "@/types/hotels";
import {
  parseGuardedNumber,
  type CancellationTierRow,
} from "./hotel-moderator-shared";

interface HotelModeratorProfileTabProps {
  selectedHotelId: string;
  selectedHotel: HotelItem | null;
  loading: boolean;
  isUploadingPhoto: boolean;
  name: string;
  setName: (v: string) => void;
  city: string;
  setCity: (v: string) => void;
  country: string;
  setCountry: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  checkInTime: string;
  setCheckInTime: (v: string) => void;
  checkOutTime: string;
  setCheckOutTime: (v: string) => void;
  imagesText: string;
  setImagesText: (v: string) => void;
  previewImages: string[];
  tiers: CancellationTierRow[];
  setTiers: Dispatch<SetStateAction<CancellationTierRow[]>>;
  onAddTier: () => void;
  onSaveHotel: (e: FormEvent, asNew: boolean) => void;
  onSavePolicies: (e: FormEvent) => void;
  onUploadPhoto: (file: File) => void;
  onRemovePhoto: (url: string) => void;
}

function PropertyPhotosSection({
  name,
  previewImages,
  selectedHotelId,
  isUploadingPhoto,
  onUploadPhoto,
  onRemovePhoto,
}: {
  name: string;
  previewImages: string[];
  selectedHotelId: string;
  isUploadingPhoto: boolean;
  onUploadPhoto: (file: File) => void;
  onRemovePhoto: (url: string) => void;
}) {
  return (
    <>
      {previewImages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {previewImages.slice(0, 5).map((src, idx) => (
            <div
              key={src}
              className="relative aspect-[16/10] overflow-hidden border border-[var(--rule)] rounded-none rounded-br-[18px] bg-[var(--panel-gray)] group"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${name || "Property"} preview ${idx + 1}`}
                className="absolute inset-0 h-full w-full object-cover"
              />
              {selectedHotelId && (
                <button
                  type="button"
                  disabled={isUploadingPhoto}
                  onClick={() => onRemovePhoto(src)}
                  aria-label={`Remove photo ${idx + 1}`}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/90 hover:bg-white border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {selectedHotelId && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border border-[var(--rule)] bg-[var(--panel-gray)]/40">
          <div>
            <div className="text-xs font-semibold text-[var(--ink)]">
              Upload Property Photos ({previewImages.length}/5)
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              JPG or PNG images up to 5 MB each. Maximum 5 photos per property.
            </p>
          </div>
          <label
            htmlFor="hotel-photo-upload"
            className={`h-9 px-4 rounded-full border border-[var(--ink)] bg-white hover:bg-[var(--ink)] hover:text-white text-[var(--ink)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              isUploadingPhoto || previewImages.length >= 5
                ? "opacity-45 pointer-events-none"
                : "cursor-pointer"
            } ${TACTILE_BUTTON}`}
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>{isUploadingPhoto ? "Uploading…" : "Upload JPG / PNG"}</span>
            <input
              id="hotel-photo-upload"
              type="file"
              accept="image/jpeg,image/png"
              disabled={isUploadingPhoto || previewImages.length >= 5}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) onUploadPhoto(file);
              }}
            />
          </label>
        </div>
      )}
    </>
  );
}

function CancellationPolicyForm({
  tiers,
  setTiers,
  loading,
  selectedHotelId,
  onAddTier,
  onSavePolicies,
}: {
  tiers: CancellationTierRow[];
  setTiers: Dispatch<SetStateAction<CancellationTierRow[]>>;
  loading: boolean;
  selectedHotelId: string;
  onAddTier: () => void;
  onSavePolicies: (e: FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSavePolicies}
      className="xl:col-span-4 border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-6 sm:p-7 space-y-5"
    >
      <div className="border-b border-[var(--rule)] pb-4">
        <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
          Cancellation Policy
        </h2>
        <p className="text-xs text-[var(--muted)] mt-1">
          Define refund tiers based on how many days before check-in a guest cancels.
        </p>
      </div>

      <div className="space-y-3">
        {tiers.map((tier) => (
          <div
            key={tier.id}
            className="grid grid-cols-[1fr_1fr_auto] items-end gap-2.5 border border-[var(--rule)] p-3 bg-[var(--panel-gray)]/35"
          >
            <div>
              <span className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                Days before
              </span>
              <EditorialNumberInput
                size="sm"
                controls="stepper"
                suffix="days"
                min={0}
                max={365}
                value={tier.daysBeforeCheckIn}
                onChange={(raw) => {
                  const val = parseGuardedNumber(raw, 0);
                  setTiers((prev) =>
                    prev.map((t) =>
                      t.id === tier.id ? { ...t, daysBeforeCheckIn: val } : t
                    )
                  );
                }}
                ariaLabel="Days before check-in"
              />
            </div>
            <div>
              <span className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                Refund %
              </span>
              <EditorialNumberInput
                size="sm"
                controls="stepper"
                suffix="%"
                min={0}
                max={100}
                step={5}
                shiftStep={10}
                value={tier.refundPercentage}
                onChange={(raw) => {
                  const val = parseGuardedNumber(raw, 0);
                  setTiers((prev) =>
                    prev.map((t) =>
                      t.id === tier.id ? { ...t, refundPercentage: val } : t
                    )
                  );
                }}
                ariaLabel="Refund percentage"
              />
            </div>
            <button
              type="button"
              disabled={tiers.length <= 1}
              onClick={() =>
                setTiers((prev) => prev.filter((t) => t.id !== tier.id))
              }
              aria-label="Remove tier"
              className="h-9 w-9 border border-[var(--rule)] bg-white hover:border-[var(--ink)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-35 cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onAddTier}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] hover:text-[var(--terracotta)] transition-colors cursor-pointer"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Add tier</span>
        </button>

        <button
          type="submit"
          disabled={loading || !selectedHotelId}
          className={`h-10 px-6 rounded-full bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 ${TACTILE_BUTTON}`}
        >
          {loading ? "Saving…" : "Save Policies"}
        </button>
      </div>
    </form>
  );
}

export function HotelModeratorProfileTab({
  selectedHotelId,
  selectedHotel,
  loading,
  isUploadingPhoto,
  name,
  setName,
  city,
  setCity,
  country,
  setCountry,
  address,
  setAddress,
  description,
  setDescription,
  checkInTime,
  setCheckInTime,
  checkOutTime,
  setCheckOutTime,
  imagesText,
  setImagesText,
  previewImages,
  tiers,
  setTiers,
  onAddTier,
  onSaveHotel,
  onSavePolicies,
  onUploadPhoto,
  onRemovePhoto,
}: HotelModeratorProfileTabProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={(e) => onSaveHotel(e, false)}
        className="xl:col-span-8 border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
              {selectedHotelId ? "Property Details & Photography" : "New Property Listing"}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-1">
              Public listing details displayed to travelers on Voya Hotels.
            </p>
          </div>
          {selectedHotel && (
            <span className="text-xs font-semibold text-[var(--ink)] tabular-nums">
              {(selectedHotel.reviewCount ?? 0) > 0 && (selectedHotel.averageRating ?? 0) > 0
                ? `${selectedHotel.averageRating!.toFixed(1)} rating · ${selectedHotel.reviewCount} reviews`
                : "No rating yet"}
            </span>
          )}
        </div>

        <PropertyPhotosSection
          name={name}
          previewImages={previewImages}
          selectedHotelId={selectedHotelId}
          isUploadingPhoto={isUploadingPhoto}
          onUploadPhoto={onUploadPhoto}
          onRemovePhoto={onRemovePhoto}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
          <label className="block sm:col-span-2">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Property Name *
            </span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nile Heritage Grand Hotel"
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">City *</span>
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Cairo"
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Country *</span>
            <input
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Egypt"
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Street Address *
            </span>
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="1122 Corniche El Nil, Garden City, Cairo"
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Check-in Time *
            </span>
            <input
              required
              value={checkInTime}
              onChange={(e) => setCheckInTime(e.target.value)}
              placeholder="14:00"
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Check-out Time *
            </span>
            <input
              required
              value={checkOutTime}
              onChange={(e) => setCheckOutTime(e.target.value)}
              placeholder="12:00"
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm tabular-nums outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Gallery Photo URLs (comma-separated)
            </span>
            <input
              value={imagesText}
              onChange={(e) => setImagesText(e.target.value)}
              placeholder="https://images.unsplash.com/..."
              className="w-full h-11 border border-[var(--rule)] focus:border-[var(--ink)] bg-white px-3.5 text-sm outline-none transition-colors rounded-none"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Property Description *
            </span>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the property location, atmosphere, and standout amenities."
              className="w-full border border-[var(--rule)] focus:border-[var(--ink)] bg-white p-3.5 text-sm leading-relaxed outline-none transition-colors rounded-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {selectedHotelId && (
            <button
              type="submit"
              disabled={loading}
              className={`h-11 px-7 rounded-full bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-45 ${TACTILE_BUTTON}`}
            >
              {loading ? "Saving…" : "Save Property Changes"}
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={(e) => onSaveHotel(e, true)}
            className={`h-11 px-6 rounded-full border border-[var(--ink)] hover:bg-[var(--ink)] hover:text-white text-[var(--ink)] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-45 ${TACTILE_BUTTON}`}
          >
            {loading ? "Saving…" : "Create as New Property"}
          </button>
        </div>
      </form>

      <CancellationPolicyForm
        tiers={tiers}
        setTiers={setTiers}
        loading={loading}
        selectedHotelId={selectedHotelId}
        onAddTier={onAddTier}
        onSavePolicies={onSavePolicies}
      />
    </div>
  );
}
