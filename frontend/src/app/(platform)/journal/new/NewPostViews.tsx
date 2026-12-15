"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { ArrowUpRightIcon, RestartIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import type { ItinerarySummaryItem } from "@/types/itineraries";
import StoryImages, { type StoryImage } from "../StoryImages";

export function NewPostSignedOut() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-24 text-center">
      <h1 className="text-5xl font-bold tracking-tight">Share your story.</h1>

      <p className="mt-5 text-[var(--muted)]">
        Sign in to write and publish travel stories.
      </p>

      <Link
        href="/login?returnTo=%2Fjournal%2Fnew"
        className="inline-flex items-center justify-center mt-8 bg-[var(--ink)] text-white rounded-full h-12 px-8 font-semibold"
      >
        Sign In
      </Link>
    </main>
  );
}

export function NewPostDraftSaved({ onReset }: { onReset: () => void }) {
  return (
    <main className="max-w-3xl mx-auto px-6 py-24 text-center">
      <h1 className="text-5xl font-bold tracking-tight">Draft saved.</h1>

      <p className="mt-5 text-[var(--muted)]">Your story is saved privately.</p>

      <div className="flex flex-wrap justify-center gap-4 mt-8">
        <Link
          href="/journal"
          replace
          className="inline-flex items-center justify-center h-12 px-7 rounded-full border border-[var(--rule)] font-semibold"
        >
          Back to Journal
        </Link>

        <button
          type="button"
          onClick={onReset}
          className="h-12 px-7 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <span>Write Another Story</span>
          <ArrowUpRightIcon className="w-4 h-4 text-white" />
        </button>
      </div>
    </main>
  );
}

export function NewPostFormFields({
  title,
  body,
  tags,
  itineraryId,
  itineraries,
  loadingItineraries,
  postId,
  images,
  disabled,
  error,
  savingAction,
  onTitleChange,
  onBodyChange,
  onTagsChange,
  onItineraryIdChange,
  onImagesChange,
  onImageBusyChange,
  onSave,
}: {
  title: string;
  body: string;
  tags: string;
  itineraryId: string;
  itineraries: ItinerarySummaryItem[];
  loadingItineraries: boolean;
  postId: string | null;
  images: StoryImage[];
  disabled: boolean;
  error: string;
  savingAction: "draft" | "published" | "photos" | null;
  onTitleChange: (value: string) => void;
  onBodyChange: (value: string) => void;
  onTagsChange: (value: string) => void;
  onItineraryIdChange: (value: string) => void;
  onImagesChange: (images: StoryImage[]) => void;
  onImageBusyChange: (busy: boolean) => void;
  onSave: (action: "draft" | "published" | "photos") => void;
}) {
  const itineraryOptions = useMemo<VoyaSelectOption[]>(() => {
    const noneOption: VoyaSelectOption = {
      value: "",
      label: loadingItineraries ? "Loading your itineraries…" : "None",
      sublabel: loadingItineraries ? undefined : "No itinerary attached",
    };
    return [
      noneOption,
      ...itineraries.map((itinerary) => ({
        value: itinerary._id,
        label: itinerary.title,
        sublabel:
          itinerary.visibility === "private"
            ? `${itinerary.country} · Private`
            : itinerary.country,
      })),
    ];
  }, [itineraries, loadingItineraries]);

  const itineraryDisabled = disabled || loadingItineraries;

  return (
    <div className="mt-12 space-y-8">
      <div>
        <label htmlFor="title" className="block font-semibold mb-3">
          Story title
        </label>

        <input
          id="title"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          maxLength={150}
          disabled={disabled}
          placeholder="Three days in Cairo"
          className="w-full border border-[var(--rule)] bg-white p-4 text-xl outline-none focus:border-[var(--ink)] rounded-none"
        />

        <p className="mt-2 text-right text-xs text-[var(--muted)] tabular-nums">
          {title.length}/150
        </p>
      </div>

      <div>
        <label htmlFor="body" className="block font-semibold mb-3">
          Your story
        </label>

        <textarea
          id="body"
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          rows={12}
          disabled={disabled}
          placeholder="Tell us about your journey..."
          className="w-full border border-[var(--rule)] bg-white p-4 leading-relaxed outline-none focus:border-[var(--ink)] resize-y rounded-none"
        />
      </div>

      <div>
        <label htmlFor="tags" className="block font-semibold mb-3">
          Tags
        </label>

        <input
          id="tags"
          type="text"
          value={tags}
          onChange={(e) => onTagsChange(e.target.value)}
          disabled={disabled}
          placeholder="Cairo, Egypt, History"
          className="w-full border border-[var(--rule)] bg-white p-4 outline-none focus:border-[var(--ink)] rounded-none"
        />

        <p className="mt-2 text-sm text-[var(--muted)]">
          Separate tags with commas. Maximum 5 tags, 30 characters each.
        </p>
      </div>

      <div>
        <span className="block font-semibold mb-3">
          Trip itinerary <span className="font-normal text-[var(--muted)]">(optional)</span>
        </span>

        <div
          aria-disabled={itineraryDisabled}
          className={itineraryDisabled ? "pointer-events-none opacity-60" : undefined}
        >
          <HotelSelectDropdown
            ariaLabel="Trip itinerary"
            value={itineraryId}
            options={itineraryOptions}
            placeholder={loadingItineraries ? "Loading your itineraries…" : "None"}
            onChange={(value) => {
              if (!itineraryDisabled) {
                onItineraryIdChange(value);
              }
            }}
          />
        </div>

        <p className="mt-2 text-sm text-[var(--muted)]">
          Link a trip itinerary so readers can follow your route. Private itineraries stay visible
          only to you until made public.
        </p>
      </div>

      {postId ? (
        <StoryImages
          key={postId}
          postId={postId}
          initialImages={images}
          onChange={onImagesChange}
          onBusyChange={onImageBusyChange}
          disabled={disabled}
        />
      ) : (
        <section className="border-t border-[var(--rule)] pt-8">
          <h2 className="text-2xl font-bold">Photos</h2>

          <p className="mt-2 text-sm text-[var(--muted)]">
            Adding photos saves your story as a private draft.
          </p>

          <button
            type="button"
            onClick={() => onSave("photos")}
            disabled={disabled}
            className={`mt-4 h-12 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] px-7 font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${TACTILE_BUTTON}`}
          >
            {savingAction === "photos" && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{savingAction === "photos" ? "Preparing draft…" : "Add Photos"}</span>
          </button>
        </section>
      )}

      {error && (
        <p
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-4 border-t border-[var(--rule)] pt-8">
        <button
          type="button"
          onClick={() => onSave("draft")}
          disabled={disabled}
          className={`h-12 px-7 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${TACTILE_BUTTON}`}
        >
          {savingAction === "draft" && <RestartIcon className="w-4 h-4 animate-spin" />}
          <span>{savingAction === "draft" ? "Saving draft…" : "Save Draft"}</span>
        </button>

        <button
          type="button"
          onClick={() => onSave("published")}
          disabled={disabled}
          className={`h-12 px-7 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${TACTILE_BUTTON}`}
        >
          {savingAction === "published" && <RestartIcon className="w-4 h-4 animate-spin" />}
          <span>{savingAction === "published" ? "Publishing…" : "Publish Story"}</span>
          {savingAction !== "published" && <ArrowUpRightIcon className="w-4 h-4 text-white" />}
        </button>
      </div>
    </div>
  );
}
