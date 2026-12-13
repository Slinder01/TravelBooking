"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { CloseIcon, PlusIcon, RestartIcon } from "@/components/ui/icons";
import { EditorialConfirmDialog, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { fetchWithSession } from "@/lib/session-refresh";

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
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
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
      const response = await fetchWithSession(`/api/posts/${postId}/images`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);

        throw new Error(
          result?.message || "Unable to upload image."
        );
      }

      const newImage: StoryImage = await response.json();

      onChange([...initialImages, newImage]);
      toast.success("Photo uploaded.");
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

  async function confirmRemoveImage() {
    if (busy || !pendingDeleteId) return;
    const imageId = pendingDeleteId;

    setDeletingId(imageId);
    onBusyChange?.(true);
    setError("");

    try {
      const response = await fetchWithSession(
        `/api/posts/${postId}/images/${imageId}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error("Unable to remove image.");
      }

      onChange(
        initialImages.filter((image) => image._id !== imageId)
      );
      setPendingDeleteId(null);
      toast.success("Photo removed.");
    } catch {
      setError("Unable to remove image. Please try again.");
      toast.error("Unable to remove image.");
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
            className="group relative aspect-[4/3] overflow-hidden rounded-br-[25px] bg-[var(--panel-gray)]"
          >
            <Image
              src={image.url}
              alt={`Story photo ${index + 1}`}
              fill
              unoptimized
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />

            {index === 0 && (
              <span className="absolute top-3 left-3 bg-white text-black text-xs font-semibold px-3 py-1 rounded-full">
                Cover
              </span>
            )}

            <button
              type="button"
              aria-label={`Remove photo ${index + 1}`}
              onClick={() => setPendingDeleteId(image._id)}
              disabled={busy}
              className={`absolute top-3 right-3 bg-white text-[var(--ink)] w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--status-alert-bg)] hover:text-[var(--status-alert)] disabled:opacity-50 ${TACTILE_BUTTON}`}
            >
              {deletingId === image._id ? (
                <RestartIcon className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloseIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        ))}

        {initialImages.length < 5 && (
          <label
            className={`aspect-[4/3] border border-dashed border-[var(--rule)] hover:border-[var(--ink)] rounded-br-[25px] flex flex-col items-center justify-center gap-2 hover:bg-[var(--panel-gray)]/50 transition-colors ${
              busy
                ? "opacity-50 cursor-wait"
                : "cursor-pointer"
            }`}
          >
            <span className="w-9 h-9 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)]">
              {uploading ? (
                <RestartIcon className="w-4 h-4 animate-spin" />
              ) : (
                <PlusIcon className="w-5 h-5" />
              )}
            </span>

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
        The first photo becomes your cover and is cropped to a landscape frame.
      </p>

      <p className="mt-2 text-sm text-[var(--muted)]">
        Photo changes are saved immediately.
      </p>

      {error && (
        <p role="alert" className="mt-4 border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]">
          {error}
        </p>
      )}

      <EditorialConfirmDialog
        isOpen={Boolean(pendingDeleteId)}
        title="Remove story photo"
        description="This photo will be permanently removed from your story."
        confirmLabel="Remove photo"
        busyLabel="Removing…"
        busy={Boolean(deletingId)}
        onClose={() => setPendingDeleteId(null)}
        onConfirm={confirmRemoveImage}
      />
    </section>
  );
}