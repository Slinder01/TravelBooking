"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { PageTransition } from "@/components/ui/page-transition";
import { useAuth } from "@/components/providers/auth-provider";
import {
  fetchUserItinerariesForPicker,
  parseStoryTags,
  saveStoryDraftOrPost,
} from "@/lib/journal-api";
import type { ItinerarySummaryItem } from "@/types/itineraries";
import type { StoryImage } from "../StoryImages";
import {
  NewPostDraftSaved,
  NewPostFormFields,
  NewPostSignedOut,
} from "./NewPostViews";

function validateNewStory(title: string, body: string, rawTags: string): string | null {
  if (!title.trim() || !body.trim()) {
    return "Enter a title and story before saving or adding photos.";
  }

  const formattedTags = parseStoryTags(rawTags);
  if (formattedTags.length > 5 || formattedTags.some((tag) => tag.length > 30)) {
    return "Use up to 5 tags, with a maximum of 30 characters each.";
  }

  return null;
}

function NewPostContent() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [itineraryId, setItineraryId] = useState("");
  const [itineraries, setItineraries] = useState<ItinerarySummaryItem[]>([]);
  const [itinerariesLoadedFor, setItinerariesLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [savingAction, setSavingAction] = useState<"draft" | "published" | "photos" | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const [postId, setPostId] = useState<string | null>(null);
  const [images, setImages] = useState<StoryImage[]>([]);
  const [imageBusy, setImageBusy] = useState(false);

  const loadingItineraries = Boolean(user) && itinerariesLoadedFor !== user?.id;

  useEffect(() => {
    if (!user) return;
    let active = true;
    const uid = user.id;
    fetchUserItinerariesForPicker()
      .then((items) => {
        if (active) setItineraries(items);
      })
      .catch(() => {
        if (active) setItineraries([]);
      })
      .finally(() => {
        if (active) setItinerariesLoadedFor(uid);
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function handleSave(action: "draft" | "published" | "photos") {
    if (savingAction || imageBusy) return;
    setError("");

    const validationError = validateNewStory(title, body, tags);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSavingAction(action);
    try {
      const saved = await saveStoryDraftOrPost(postId, {
        title: title.trim(),
        body: body.trim(),
        tags: parseStoryTags(tags),
        status: action === "published" ? "published" : "draft",
        itineraryId: itineraryId || null,
      });
      setPostId(saved._id);
      setImages(saved.images ?? []);

      if (action === "published") {
        toast.success("Story published.");
        router.push("/journal");
        return;
      }

      if (action === "draft") {
        toast.success("Draft saved.");
        setDraftSaved(true);
      } else {
        toast.success("Draft created — you can now add photos.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to save story.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSavingAction(null);
    }
  }

  function resetDraftForm() {
    setTitle("");
    setBody("");
    setTags("");
    setItineraryId("");
    setError("");
    setSavingAction(null);
    setPostId(null);
    setImages([]);
    setImageBusy(false);
    setDraftSaved(false);
  }

  if (isLoading) {
    return <div className="p-16 text-center">Loading...</div>;
  }

  if (!user) {
    return <NewPostSignedOut />;
  }

  if (draftSaved) {
    return <NewPostDraftSaved onReset={resetDraftForm} />;
  }

  return (
    <main className="w-full max-w-4xl mx-auto px-6 py-16">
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

      <h1 className="mt-8 text-5xl md:text-[64px] font-bold tracking-tight leading-none text-[var(--ink)]">
        Write a story.
      </h1>

      <p className="mt-5 text-lg text-[var(--muted)]">
        Share a place, a memory or an unforgettable journey.
      </p>

      <NewPostFormFields
        title={title}
        body={body}
        tags={tags}
        itineraryId={itineraryId}
        itineraries={itineraries}
        loadingItineraries={loadingItineraries}
        postId={postId}
        images={images}
        disabled={Boolean(savingAction) || imageBusy}
        error={error}
        savingAction={savingAction}
        onTitleChange={setTitle}
        onBodyChange={setBody}
        onTagsChange={setTags}
        onItineraryIdChange={setItineraryId}
        onImagesChange={setImages}
        onImageBusyChange={setImageBusy}
        onSave={handleSave}
      />
    </main>
  );
}

export default function NewPostPage() {
  return (
    <PageTransition>
      <NewPostContent />
    </PageTransition>
  );
}
