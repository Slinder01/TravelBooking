"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, m, useAnimate } from "motion/react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { BookmarkIcon, BookmarkOutlineIcon } from "@/components/ui/icons";
import {
  KINETIC_EASE,
  KINETIC_TAP_SPRING,
  KineticBurst,
} from "@/components/ui/micro-interactions";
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
  const [burstId, setBurstId] = useState(0);
  const [ribbonScope, animateRibbon] = useAnimate<HTMLSpanElement>();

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
    const toastId = `favourite-${itemType}`;
    if (nextSaved) {
      setBurstId((id) => id + 1);
      if (ribbonScope.current) {
        void animateRibbon(
          ribbonScope.current,
          {
            y: [-7, 2.5, -1, 0],
            scaleY: [0.82, 1.22, 0.94, 1],
            scaleX: [1.08, 0.92, 1.02, 1],
          },
          { duration: 0.38, times: [0, 0.42, 0.74, 1], ease: KINETIC_EASE }
        );
      }
    } else if (ribbonScope.current) {
      void animateRibbon(
        ribbonScope.current,
        { y: [2, 0], scale: [0.88, 1] },
        { duration: 0.14, ease: KINETIC_EASE }
      );
    }

    setSavedEntry({ key: activeKey, value: nextSaved });
    setBusy(true);

    try {
      if (nextSaved) {
        await addFavourite(itemType, itemId);
        toast.success(
          itemType === "hotel"
            ? "Hotel saved to your favourites."
            : "Itinerary saved to your favourites.",
          { id: toastId }
        );
      } else {
        await removeFavourite(itemType, itemId);
        toast.success(
          itemType === "hotel"
            ? "Hotel removed from your favourites."
            : "Itinerary removed from your favourites.",
          { id: toastId }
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
          : "Could not update your favourites right now.",
        { id: toastId }
      );
    } finally {
      setBusy(false);
    }
  }

  const label = saved ? "Saved" : "Save";
  const noun = itemType === "hotel" ? "hotel" : "itinerary";

  return (
    <m.button
      type="button"
      onClick={() => void handleToggle()}
      disabled={isLoading}
      aria-pressed={saved}
      aria-busy={busy}
      aria-label={
        saved ? `Remove ${noun} from favourites` : `Save ${noun} to favourites`
      }
      whileTap={{ scale: 0.95 }}
      transition={KINETIC_TAP_SPRING}
      className={cn(
        "relative overflow-visible inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold cursor-pointer select-none disabled:opacity-50 transition-[color,background-color,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
        size === "sm" ? "h-9 min-w-[90px] px-3.5 text-xs" : "h-10 min-w-[98px] px-4 text-xs",
        saved
          ? "border-[var(--ink)] bg-[var(--ink)] text-white [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--midnight)]"
          : "border-[var(--rule)] bg-white text-[var(--ink)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--ink)]",
        className
      )}
    >
      <span className="relative inline-flex items-center justify-center w-3.5 h-3.5 overflow-visible">
        <KineticBurst burstId={burstId} variant="bookmarks" />
        <span
          ref={ribbonScope}
          className="relative z-10 inline-flex items-center justify-center will-change-transform"
        >
          {saved ? (
            <BookmarkIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
          ) : (
            <BookmarkOutlineIcon className="w-3.5 h-3.5" />
          )}
        </span>
      </span>
      <span className="relative inline-flex overflow-hidden h-[1.25em] leading-[1.25]">
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={label}
            initial={{ y: saved ? 8 : -8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: saved ? -8 : 8, opacity: 0 }}
            transition={{ duration: 0.16, ease: KINETIC_EASE }}
            className="inline-block whitespace-nowrap"
          >
            {label}
          </m.span>
        </AnimatePresence>
      </span>
    </m.button>
  );
}
