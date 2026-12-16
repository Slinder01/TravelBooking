"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { CopyIcon, RestartIcon } from "@/components/ui/icons";
import { KINETIC_EASE, KINETIC_TAP_SPRING } from "@/components/ui/micro-interactions";
import { itinerariesApi, ItineraryApiError } from "@/lib/itineraries-api";
import { cn } from "@/lib/utils";
import { btnPrimary } from "./itinerary-ui";

export function CloneButton({ itineraryId }: { itineraryId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function clone() {
    setBusy(true);
    try {
      const copy = await itinerariesApi.clone(itineraryId);
      toast.success("Saved to your itineraries", {
        id: `clone-itinerary-${itineraryId}`,
        description: "This private copy is yours to edit.",
      });
      router.push(`/itineraries/${copy._id}`);
    } catch (cause) {
      setBusy(false);
      if (cause instanceof ItineraryApiError && cause.status === 401) {
        toast.error("Sign in to save this itinerary", {
          id: `clone-itinerary-${itineraryId}`,
          action: {
            label: "Sign in",
            onClick: () => router.push(`/login?returnTo=${encodeURIComponent(`/itineraries/public/${itineraryId}`)}`),
          },
        });
        return;
      }
      toast.error(cause instanceof Error ? cause.message : "Could not copy this itinerary.", {
        id: `clone-itinerary-${itineraryId}`,
      });
    }
  }

  return (
    <m.button
      type="button"
      onClick={clone}
      disabled={busy}
      whileTap={{ scale: 0.94 }}
      transition={KINETIC_TAP_SPRING}
      className={cn(btnPrimary, "group inline-flex items-center justify-center gap-2 select-none")}
    >
      <span className="relative inline-flex items-center justify-center w-4 h-4">
        <AnimatePresence mode="popLayout" initial={false}>
          {busy ? (
            <m.span
              key="copying"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.7, opacity: 0 }}
              transition={{ duration: 0.15, ease: KINETIC_EASE }}
              className="inline-flex"
            >
              <RestartIcon className="w-4 h-4 animate-spin" />
            </m.span>
          ) : (
            <m.span
              key="idle"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.15, ease: KINETIC_EASE }}
              className="inline-flex transition-transform duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5"
            >
              <CopyIcon className="w-4 h-4" />
            </m.span>
          )}
        </AnimatePresence>
      </span>
      <span>{busy ? "Copying…" : "Copy to my itineraries"}</span>
    </m.button>
  );
}
