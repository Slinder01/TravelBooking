"use client";

import { useState } from "react";
import Image from "next/image";

export type StoryImage = {
  _id: string;
  url: string;
  filename: string;
};

type StoryImagesProps = {
  postId: string;
  initialImages: StoryImage[];
  onChange: (images: StoryImage[]) => void;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
};

export default function StoryImages({
  postId,
  initialImages,
  onChange,
  disabled = false,
  onBusyChange,
}: StoryImagesProps) {
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");

  const busy = uploading || Boolean(deletingId) || disabled;

  async function uploadImage(file: File) {
    if (busy) return;

    setError("");

    if (initialImages.length >= 5) {
      setError("You can upload a maximum of 5 images.");
      return;
    }

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setError("Only JPG and PNG images are allowed.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Each image must be 5 MB or smaller.");
      return;
    }

    const formData = new FormData();
    formData.append("image", file);

    setUploading(true);
    onBusyChange?.(true);

    try {
      const response = await fetch(
        `/api/posts/${postId}/images`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);

        throw new Error(
          result?.message || "Unable to upload image."
        );
      }

      const newImage: StoryImage = await response.json();

      onChange([...initialImages, newImage]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Image upload failed."
      );
    } finally {
      setUploading(false);
      onBusyChange?.(false);
    }
  }

  async function removeImage(imageId: string) {
    if (busy) return;

    const confirmed = window.confirm(
      "Permanently remove this image?"
    );

    if (!confirmed) return;

    setDeletingId(imageId);
    onBusyChange?.(true);
    setError("");

    try {
      const response = await fetch(
        `/api/posts/${postId}/images/${imageId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (!response.ok) {
        throw new Error("Unable to remove image.");
      }

      onChange(
        initialImages.filter((image) => image._id !== imageId)
      );
    } catch {
      setError("Unable to remove image. Please try again.");
    } finally {
      setDeletingId("");
      onBusyChange?.(false);
    }
  }

  return (
    <section className="mt-10 border-t border-[var(--rule)] pt-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold tracking-tight">
          Photos
        </h2>

        <span className="text-sm text-[var(--muted)]">
          {initialImages.length} / 5
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {initialImages.map((image, index) => (
          <div
            key={image._id}
            className="relative aspect-[4/3] overflow-hidden rounded-br-[25px] bg-[var(--panel-gray)]"
          >
            <Image
              src={image.url}
              alt={`Story photo ${index + 1}`}
              fill
              unoptimized
              className="object-cover"
            />

            {index === 0 && (
              <span className="absolute top-3 left-3 bg-white text-black text-xs font-semibold px-3 py-1 rounded-full">
                Cover
              </span>
            )}

            <button
              type="button"
              aria-label={`Remove photo ${index + 1}`}
              onClick={() => removeImage(image._id)}
              disabled={busy}
              className="absolute top-3 right-3 bg-white text-black w-8 h-8 rounded-full cursor-pointer hover:bg-red-100 disabled:opacity-50"
            >
              {deletingId === image._id ? "..." : "×"}
            </button>
          </div>
        ))}

        {initialImages.length < 5 && (
          <label
            className={`aspect-[4/3] border border-dashed border-[var(--rule)] rounded-br-[25px] flex flex-col items-center justify-center gap-2 hover:bg-[var(--panel-gray)] transition-colors ${
              busy
                ? "opacity-50 cursor-wait"
                : "cursor-pointer"
            }`}
          >
            <span className="text-3xl font-light">+</span>

            <span className="text-sm font-semibold">
              {uploading ? "Uploading..." : "Add Photo"}
            </span>

            <input
              type="file"
              accept="image/jpeg,image/png"
              disabled={busy}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];

                if (file) {
                  void uploadImage(file);
                }

                event.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      <p className="mt-4 text-sm text-[var(--muted)]">
        JPG or PNG. Maximum 5 MB each.
        The first photo becomes your cover.
      </p>

      <p className="mt-2 text-sm text-[var(--muted)]">
        Photo changes are saved immediately.
      </p>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}