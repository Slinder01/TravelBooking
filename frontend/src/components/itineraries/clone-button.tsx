"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { itinerariesApi, ItineraryApiError } from "@/lib/itineraries-api";
import { btnPrimary } from "./itinerary-ui";

export function CloneButton({ itineraryId }: { itineraryId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function clone() {
    setBusy(true);
    try {
      const copy = await itinerariesApi.clone(itineraryId);
      toast.success("Saved to your itineraries", { description: "This private copy is yours to edit." });
      router.push(`/itineraries/${copy._id}`);
    } catch (cause) {
      setBusy(false);
      if (cause instanceof ItineraryApiError && cause.status === 401) {
        toast.error("Sign in to save this itinerary", {
          action: {
            label: "Sign in",
            onClick: () => router.push(`/login?returnTo=${encodeURIComponent(`/itineraries/public/${itineraryId}`)}`),
          },
        });
        return;
      }
      toast.error(cause instanceof Error ? cause.message : "Could not copy this itinerary.");
    }
  }

  return (
    <button type="button" onClick={clone} disabled={busy} className={btnPrimary}>
      {busy ? "Copying…" : "Copy to my itineraries"}
    </button>
  );
}
