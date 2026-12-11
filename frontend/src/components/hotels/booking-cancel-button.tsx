"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelHotelBookingAction } from "@/lib/bookings-server";

export function BookingCancelButton({
  bookingId,
  status,
}: {
  bookingId: string;
  status: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isCancelled = status.toLowerCase().includes("cancel");
  if (isCancelled) {
    return null;
  }

  function handleCancel() {
    setError(null);
    startTransition(async () => {
      const res = await cancelHotelBookingAction(bookingId);
      if (!res.ok) {
        setError(res.message || "Unable to cancel reservation.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={isPending}
        onClick={handleCancel}
        className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full cursor-pointer disabled:opacity-50"
      >
        {isPending ? "Cancelling..." : "Cancel Reservation"}
      </button>
      {error && <p className="text-sm text-[var(--muted)]">{error}</p>}
    </div>
  );
}