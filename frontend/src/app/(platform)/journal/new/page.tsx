"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/auth-provider";
import StoryImages, { type StoryImage } from "../StoryImages";

export default function NewPostPage() {
  const { user, isLoading } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [postId, setPostId] = useState<string | null>(null);
  const [images, setImages] = useState<StoryImage[]>([]);
  const [imageBusy, setImageBusy] = useState(false);

async function handleSave(action: "draft" | "published" | "photos") {
  if (saving || imageBusy) return;

  setError("");

  if (!title.trim() || !body.trim()) {
    setError("Enter a title and story before saving or adding photos.");
    return;
  }

  const formattedTags = [
    ...new Set(
      tags.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean)
    ),
  ];

  if (formattedTags.length > 5 || formattedTags.some((tag) => tag.length > 30)) {
    setError("Use up to 5 tags, with a maximum of 30 characters each.");
    return;
  }

  setSaving(true);

  try {
    const response = await fetch(postId ? `/api/posts/${postId}` : "/api/posts", {
      method: postId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        title: title.trim(),
        body: body.trim(),
        tags: formattedTags,
        status: action === "published" ? "published" : "draft",
      }),
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const message = result?.message;
      throw new Error(
        Array.isArray(message) ? message.join(", ") : message || "Unable to save story."
      );
    }

    const saved: { _id: string; images?: StoryImage[] } = await response.json();
    setPostId(saved._id);
    setImages(saved.images ?? []);

    if (action === "published") {
      window.location.assign("/journal");
      return;
    }

    if (action === "draft") {
      setDraftSaved(true);
    }

    // For "photos", stay in the editor. The saved ID opens the uploader.
    setSaving(false);
  } catch (err) {
    setError(err instanceof Error ? err.message : "Unable to save story.");
    setSaving(false);
  }
}

  if (isLoading) {
    return (
      <div className="p-16 text-center">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-24 text-center">
        <h1 className="text-5xl font-bold tracking-tight">
          Share your story.
        </h1>

        <p className="mt-5 text-[var(--muted)]">
          Sign in to write and publish travel stories.
        </p>

        <Link
          href="/login"
          className="inline-flex items-center justify-center mt-8 bg-[var(--ink)] text-white rounded-full h-12 px-8 font-semibold"
        >
          Sign In
        </Link>
      </main>
    );
  }

  if (draftSaved) {
  return (
    <main className="max-w-3xl mx-auto px-6 py-24 text-center">
      <h1 className="text-5xl font-bold tracking-tight">
        Draft saved.
      </h1>

      <p className="mt-5 text-[var(--muted)]">
        Your story is saved privately.
      </p>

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
          onClick={() => {
            setTitle("");
            setBody("");
            setTags("");
            setError("");
            setSaving(false);
            setPostId(null);
            setImages([]);
            setImageBusy(false);
            setDraftSaved(false);
          }}
          className="h-12 px-7 rounded-full bg-[var(--ink)] text-white font-semibold cursor-pointer"
        >
          Write Another Story ↗
        </button>
      </div>
    </main>
  );
}

  return (
    <main className="w-full max-w-4xl mx-auto px-6 py-16">
      <Link
        href="/journal"
        className="text-sm text-[var(--muted)] hover:text-[var(--ink)]"
      >
        ← Back to Journal
      </Link>

      <h1 className="mt-8 text-5xl md:text-[64px] font-bold tracking-tight leading-none">
        Write a story.
      </h1>

      <p className="mt-5 text-lg text-[var(--muted)]">
        Share a place, a memory or an unforgettable journey.
      </p>

      <div className="mt-12 space-y-8">
        <div>
          <label
            htmlFor="title"
            className="block font-semibold mb-3"
          >
            Story title
          </label>

          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={150}
            disabled={saving || imageBusy}

            placeholder="Three days in Cairo"
            className="w-full border border-[var(--rule)] rounded-br-[25px] p-5 text-xl outline-none focus:border-[var(--ink)]"
          />

          <p className="mt-2 text-right text-xs text-[var(--muted)]">
            {title.length}/150
          </p>
        </div>

        <div>
          <label
            htmlFor="body"
            className="block font-semibold mb-3"
          >
            Your story
          </label>

          <textarea
            id="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={12}
            disabled={saving || imageBusy}
            placeholder="Tell us about your journey..."
            className="w-full border border-[var(--rule)] rounded-br-[25px] p-5 leading-relaxed outline-none focus:border-[var(--ink)] resize-y"
          />
        </div>

        <div>
          <label
            htmlFor="tags"
            className="block font-semibold mb-3"
          >
            Tags
          </label>

          <input
            id="tags"
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            disabled={saving || imageBusy}
            placeholder="Cairo, Egypt, History"
            className="w-full border border-[var(--rule)] rounded-br-[25px] p-5 outline-none focus:border-[var(--ink)]"
          />

          <p className="mt-2 text-sm text-[var(--muted)]">
            Separate tags with commas. Maximum 5 tags,
            30 characters each.
          </p>
        </div>

        {postId ? (
  <StoryImages
    key={postId}
    postId={postId}
    initialImages={images}
    onChange={setImages}
    onBusyChange={setImageBusy}
    disabled={saving || imageBusy}
  />
) : (
  <section className="border-t border-[var(--rule)] pt-8">
    <h2 className="text-2xl font-bold">Photos</h2>

    <p className="mt-2 text-sm text-[var(--muted)]">
      Adding photos saves your story as a private draft.
    </p>

    <button
      type="button"
      onClick={() => handleSave("photos")}
      disabled={saving || imageBusy}
      className="mt-4 h-12 rounded-full border border-[var(--rule)] px-7 font-semibold disabled:opacity-50"
    >
      Add Photos
    </button>
  </section>
)}

        {error && (
          <p
            role="alert"
            className="text-red-700 text-sm"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-4 border-t border-[var(--rule)] pt-8">
          <button
            type="button"
            onClick={() => handleSave("draft")}
            disabled={saving || imageBusy}
            className="h-12 px-7 rounded-full border border-[var(--rule)] font-semibold cursor-pointer hover:bg-[var(--panel-gray)] disabled:opacity-50"
          >
            Save Draft
          </button>

          <button
            type="button"
            onClick={() => handleSave("published")}
            disabled={saving || imageBusy}
            className="h-12 px-7 rounded-full bg-[var(--ink)] text-white font-semibold cursor-pointer hover:bg-[var(--ink-hover)] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Publish Story ↗"}
          </button>
        </div>
      </div>
    </main>
  );
}