"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { m } from "motion/react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { BookmarkIcon, BookmarkOutlineIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import {
  addFavourite,
  FavouritesApiError,
  fetchFavouriteIds,
  removeFavourite,
  type FavouriteItemType,
} from "@/lib/favourites-api";
import { cn } from "@/lib/utils";

interface FavouriteButtonProps {
  itemType: FavouriteItemType;
  itemId: string;
  size?: "sm" | "md";
  className?: string;
}

export function FavouriteButton({
  itemType,
  itemId,
  size = "md",
  className,
}: FavouriteButtonProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [savedEntry, setSavedEntry] = useState<{
    key: string;
    value: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const activeKey = user ? `${user.id}:${itemType}:${itemId}` : "";
  const saved = Boolean(user) && savedEntry?.key === activeKey ? savedEntry.value : false;

  useEffect(() => {
    if (isLoading || !user) return;

    let cancelled = false;
    const key = `${user.id}:${itemType}:${itemId}`;

    fetchFavouriteIds()
      .then((ids) => {
        if (cancelled) return;
        const pool = itemType === "hotel" ? ids.hotelIds : ids.itineraryIds;
        setSavedEntry({ key, value: pool.includes(itemId) });
      })
      .catch(() => {
        // Leave button in default unsaved state on transient network failure
      });

    return () => {
      cancelled = true;
    };
  }, [isLoading, user, itemType, itemId]);

  async function handleToggle() {
    if (busy || isLoading) return;

    const fallbackPath =
      itemType === "hotel"
        ? `/hotels/${itemId}`
        : `/itineraries/public/${itemId}`;
    const returnTarget = pathname || fallbackPath;

    if (!user) {
      router.push(`/login?returnTo=${encodeURIComponent(returnTarget)}`);
      return;
    }

    const nextSaved = !saved;
    setSavedEntry({ key: activeKey, value: nextSaved });
    setBusy(true);

    try {
      if (nextSaved) {
        await addFavourite(itemType, itemId);
        toast.success(
          itemType === "hotel"
            ? "Hotel saved to your favourites."
            : "Itinerary saved to your favourites."
        );
      } else {
        await removeFavourite(itemType, itemId);
        toast.success(
          itemType === "hotel"
            ? "Hotel removed from your favourites."
            : "Itinerary removed from your favourites."
        );
      }
    } catch (error) {
      setSavedEntry({ key: activeKey, value: !nextSaved });
      if (error instanceof FavouritesApiError && error.status === 401) {
        router.push(`/login?returnTo=${encodeURIComponent(returnTarget)}`);
        return;
      }
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update your favourites right now."
      );
    } finally {
      setBusy(false);
    }
  }

  const label = saved ? "Saved" : "Save";
  const noun = itemType === "hotel" ? "hotel" : "itinerary";

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={busy || isLoading}
      aria-pressed={saved}
      aria-label={
        saved ? `Remove ${noun} from favourites` : `Save ${noun} to favourites`
      }
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
        size === "sm" ? "h-9 px-3.5 text-xs" : "h-10 px-4 text-xs",
        saved
          ? "border-[var(--ink)] bg-[var(--ink)] text-white hover:bg-[var(--midnight)]"
          : "border-[var(--rule)] bg-white text-[var(--ink)] hover:border-[var(--ink)]",
        TACTILE_BUTTON,
        className
      )}
    >
      <m.span
        key={saved ? "saved" : "unsaved"}
        initial={{ scale: 0.78 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 22 }}
        className="inline-flex items-center justify-center"
      >
        {saved ? (
          <BookmarkIcon className="w-3.5 h-3.5" />
        ) : (
          <BookmarkOutlineIcon className="w-3.5 h-3.5" />
        )}
      </m.span>
      <span>{label}</span>
    </button>
  );
}
