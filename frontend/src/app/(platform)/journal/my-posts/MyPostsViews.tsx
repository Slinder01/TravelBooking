"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { AttachedItineraryCard } from "@/components/journal/attached-itinerary-card";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChatIcon,
  HeartIcon,
  RestartIcon,
} from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import type { AttachedItinerary, MyPost, PostDetails } from "@/lib/journal-api";
import type { ItinerarySummaryItem } from "@/types/itineraries";
import StoryImages, { type StoryImage } from "../StoryImages";

const POST_CREATED_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function MyPostsSignedOut() {
  return (
    <main className="text-center py-24 px-6">
      <h1 className="text-4xl font-bold">Your stories await.</h1>

      <p className="mt-4 text-[var(--muted)]">
        Sign in to access your posts and drafts.
      </p>

      <Link
        href="/login?returnTo=%2Fjournal%2Fmy-posts"
        className="inline-flex items-center mt-8 bg-[var(--ink)] text-white rounded-full h-12 px-8"
      >
        Sign In
      </Link>
    </main>
  );
}

export function MyPostEditorView({
  editTitle,
  editBody,
  editTags,
  editItineraryId,
  itineraries,
  loadingItineraries,
  currentAttachedItinerary,
  saving,
  actionError,
  onTitleChange,
  onBodyChange,
  onTagsChange,
  onItineraryIdChange,
  onCancel,
  onSave,
}: {
  editTitle: string;
  editBody: string;
  editTags: string;
  editItineraryId: string;
  itineraries: ItinerarySummaryItem[];
  loadingItineraries: boolean;
  currentAttachedItinerary?: AttachedItinerary | null;
  saving: boolean;
  actionError: string;
  onTitleChange: (value: string) => void;
  onBodyChange: (value: string) => void;
  onTagsChange: (value: string) => void;
  onItineraryIdChange: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const hasCurrentInList =
    !currentAttachedItinerary ||
    itineraries.some((item) => item._id === currentAttachedItinerary._id);

  const itineraryOptions = useMemo<VoyaSelectOption[]>(() => {
    const options: VoyaSelectOption[] = [
      {
        value: "",
        label: loadingItineraries ? "Loading your itineraries…" : "None",
        sublabel: loadingItineraries ? undefined : "No itinerary attached",
      },
    ];
    if (!hasCurrentInList && currentAttachedItinerary) {
      options.push({
        value: currentAttachedItinerary._id,
        label: currentAttachedItinerary.title,
        sublabel: currentAttachedItinerary.country,
      });
    }
    for (const itinerary of itineraries) {
      options.push({
        value: itinerary._id,
        label: itinerary.title,
        sublabel:
          itinerary.visibility === "private"
            ? `${itinerary.country} · Private`
            : itinerary.country,
      });
    }
    return options;
  }, [itineraries, loadingItineraries, hasCurrentInList, currentAttachedItinerary]);

  const itineraryDisabled = saving || loadingItineraries;

  return (
    <main className="w-full max-w-4xl mx-auto px-6 py-16">
      <h1 className="text-5xl font-bold tracking-tight">Edit Story</h1>

      <div className="mt-10 space-y-8">
        <div>
          <label htmlFor="edit-story-title" className="block font-semibold mb-3">
            Story title
          </label>

          <input
            id="edit-story-title"
            type="text"
            value={editTitle}
            onChange={(e) => onTitleChange(e.target.value)}
            maxLength={150}
            disabled={saving}
            className="w-full border border-[var(--rule)] bg-white p-4 outline-none focus:border-[var(--ink)] rounded-none"
          />
        </div>

        <div>
          <label htmlFor="edit-story-body" className="block font-semibold mb-3">
            Your story
          </label>

          <textarea
            id="edit-story-body"
            value={editBody}
            onChange={(e) => onBodyChange(e.target.value)}
            rows={12}
            disabled={saving}
            className="w-full border border-[var(--rule)] bg-white p-4 outline-none focus:border-[var(--ink)] rounded-none"
          />
        </div>

        <div>
          <label htmlFor="edit-story-tags" className="block font-semibold mb-3">
            Tags
          </label>

          <input
            id="edit-story-tags"
            type="text"
            value={editTags}
            onChange={(e) => onTagsChange(e.target.value)}
            disabled={saving}
            className="w-full border border-[var(--rule)] bg-white p-4 outline-none focus:border-[var(--ink)] rounded-none"
          />

          <p className="mt-2 text-sm text-[var(--muted)]">
            Separate tags with commas. Maximum 5 tags.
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
              value={editItineraryId}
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

        {actionError && (
          <p
            className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
            role="alert"
          >
            {actionError}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-4 border-t border-[var(--rule)] pt-8">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="h-12 px-7 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] cursor-pointer font-semibold transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="h-12 px-7 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </main>
  );
}

export function MyPostDetailView({
  post,
  publishing,
  deleting,
  imageBusy,
  actionError,
  publishError,
  onBack,
  onImagesChange,
  onImageBusyChange,
  onEdit,
  onDelete,
  onPublish,
}: {
  post: PostDetails;
  publishing: boolean;
  deleting: boolean;
  imageBusy: boolean;
  actionError: string;
  publishError: string;
  onBack: () => void;
  onImagesChange: (images: StoryImage[]) => void;
  onImageBusyChange: (busy: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onPublish: () => void;
}) {
  const locked = publishing || deleting || imageBusy;

  return (
    <main className="w-full max-w-4xl mx-auto px-6 py-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors group"
        disabled={locked}
      >
        <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
          <ArrowLeftIcon className="w-4 h-4" />
        </span>
        <span>Back to My Posts</span>
      </button>

      <p className="mt-10 text-sm capitalize text-[var(--muted)]">{post.status}</p>

      <h1 className="mt-4 text-5xl font-bold tracking-tight break-words">
        {post.title}
      </h1>

      <div className="flex flex-wrap gap-2 mt-6">
        {post.tags.map((tag) => (
          <span
            key={tag}
            className="bg-[var(--panel-gray)] rounded-full px-4 py-2 text-sm"
          >
            #{tag}
          </span>
        ))}
      </div>

      <p className="mt-10 text-lg leading-8 whitespace-pre-wrap break-words">
        {post.body}
      </p>

      {post.attachedItinerary && (
        <div className="mt-10">
          <AttachedItineraryCard itinerary={post.attachedItinerary} />
        </div>
      )}

      <StoryImages
        key={post._id}
        postId={post._id}
        initialImages={post.images ?? []}
        disabled={locked}
        onBusyChange={onImageBusyChange}
        onChange={onImagesChange}
      />

      {actionError && (
        <p
          className="mt-6 border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
          role="alert"
        >
          {actionError}
        </p>
      )}

      <div className="flex flex-wrap gap-4 mt-10">
        <button
          type="button"
          onClick={onEdit}
          disabled={locked}
          className="h-12 px-7 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] font-semibold cursor-pointer transition-colors"
        >
          Edit Story
        </button>

        <button
          type="button"
          onClick={onDelete}
          disabled={locked}
          className="h-12 px-7 rounded-full border border-[var(--status-alert)] text-[var(--status-alert)] font-semibold cursor-pointer hover:bg-[var(--status-alert-bg)] transition-colors"
        >
          {deleting ? "Deleting..." : "Delete Story"}
        </button>
      </div>

      {publishError && (
        <p
          role="alert"
          className="mt-6 border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
        >
          {publishError}
        </p>
      )}

      {post.status === "draft" && (
        <div className="mt-12 pt-8 border-t border-[var(--rule)] flex justify-end">
          <button
            type="button"
            onClick={onPublish}
            disabled={locked}
            className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            <span>{publishing ? "Publishing..." : "Publish Story"}</span>
            {!publishing && <ArrowUpRightIcon className="w-4 h-4 text-white" />}
          </button>
        </div>
      )}
    </main>
  );
}

export function MyPostListCard({
  post,
  openingId,
  onOpen,
}: {
  post: MyPost;
  openingId: string | null;
  onOpen: (id: string) => void;
}) {
  const isDraft = post.status === "draft";
  const isOpeningThis = openingId === post._id;

  return (
    <article className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white rounded-none rounded-br-[25px] p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-colors">
      <div className="min-w-0">
        <span
          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
            isDraft
              ? "bg-[var(--status-hold-bg)] text-[var(--status-hold)]"
              : "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"
          }`}
        >
          {isDraft ? "Draft" : "Published"}
        </span>

        <h2 className="mt-3 text-2xl font-bold tracking-tight break-words text-[var(--ink)]">
          {post.title}
        </h2>

        <p className="mt-1.5 text-xs text-[var(--muted)]">
          {POST_CREATED_FORMATTER.format(new Date(post.createdAt))}
        </p>

        <div className="mt-3 flex gap-4 text-xs font-semibold text-[var(--muted)] tabular-nums">
          <span className="inline-flex items-center gap-1">
            <HeartIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
            {post.likeCount} likes
          </span>
          <span className="inline-flex items-center gap-1">
            <ChatIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
            {post.commentCount} comments
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpen(post._id)}
        disabled={Boolean(openingId)}
        className={`border border-[var(--ink)] rounded-full px-6 h-11 font-bold text-sm inline-flex items-center gap-2 cursor-pointer hover:bg-[var(--ink)] hover:text-white disabled:opacity-50 shrink-0 ${TACTILE_BUTTON}`}
      >
        {isOpeningThis && <RestartIcon className="w-4 h-4 animate-spin" />}
        <span>{isOpeningThis ? "Opening…" : isDraft ? "Open Draft" : "View Story"}</span>
        {!isOpeningThis && <ArrowUpRightIcon className="w-4 h-4" />}
      </button>
    </article>
  );
}

export function MyPostsPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-center gap-5 mt-12 text-xs font-semibold tabular-nums">
      <button
        type="button"
        disabled={page === 1}
        onClick={() => onPageChange(page - 1)}
        className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-30"
      >
        <ArrowLeftIcon className="w-3.5 h-3.5" />
        <span>Previous</span>
      </button>

      <span className="text-[var(--muted)]">
        {page} / {totalPages}
      </span>

      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-30"
      >
        <span>Next</span>
        <ArrowRightIcon className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function MyPostsListView({
  posts,
  loading,
  error,
  openError,
  openingId,
  page,
  totalPages,
  onOpenPost,
  onPageChange,
}: {
  posts: MyPost[];
  loading: boolean;
  error: string;
  openError: string;
  openingId: string | null;
  page: number;
  totalPages: number;
  onOpenPost: (id: string) => void;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <main className="w-full max-w-6xl mx-auto px-6 py-16">
      <Link
        href="/journal"
        transitionTypes={["nav-back"]}
        className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
      >
        <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
          <ArrowLeftIcon className="w-4 h-4" />
        </span>
        <span>Back to Journal</span>
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-6 mt-8 mb-14 border-b border-[var(--ink)] pb-8">
        <div>
          <h1 className="text-5xl md:text-[64px] font-bold tracking-tight leading-none text-[var(--ink)]">
            My Posts
          </h1>

          <p className="mt-4 text-[var(--muted)]">
            Your published stories and private drafts.
          </p>
        </div>

        <Link
          href="/journal/new"
          transitionTypes={["nav-forward"]}
          className="inline-flex items-center justify-center gap-2 bg-[var(--ink)] hover:bg-[#303131] text-white rounded-full h-12 px-7 font-bold transition-[transform,background-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] group"
        >
          <span>Write a Story</span>
          <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>

      {loading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-28 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
          <div className="h-28 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
        >
          {error}
        </p>
      )}

      {openError && (
        <p
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)] mb-5"
        >
          {openError}
        </p>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="border border-[var(--rule)] rounded-br-[25px] py-20 text-center">
          <h2 className="text-3xl font-bold">No stories yet.</h2>

          <p className="mt-3 text-[var(--muted)]">
            Start writing your first travel story.
          </p>
        </div>
      )}

      {!loading && !error && posts.length > 0 && (
        <div className="space-y-4">
          {posts.map((post) => (
            <MyPostListCard
              key={post._id}
              post={post}
              openingId={openingId}
              onOpen={onOpenPost}
            />
          ))}
        </div>
      )}

      {!loading && !error && (
        <MyPostsPagination
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
        />
      )}
    </main>
  );
}
