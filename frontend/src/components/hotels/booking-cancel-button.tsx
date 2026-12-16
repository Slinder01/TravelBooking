"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DangerTriangleIcon } from "@/components/ui/icons";
import { EditorialConfirmDialog, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { useCurrency } from "@/components/providers/currency-provider";
import { cancelHotelBookingAction } from "@/lib/bookings-server";
import { cn } from "@/lib/utils";

export function BookingCancelButton({
  bookingId,
  status,
  checkIn,
  total,
  currency,
  policy,
}: {
  bookingId: string;
  status: string;
  checkIn: string;
  currency?: string;
  total?: number;
  policy?: { hoursBefore: number; refundPercent: number }[];
}) {
  const router = useRouter();
  const { formatPrice } = useCurrency();
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [refundEstimate, setRefundEstimate] = useState<{ rawAmount: number; percent: number } | null>(null);
  const [isPending, startTransition] = useTransition();

  if (status.toLowerCase() !== "confirmed") {
    return null;
  }

  function openConfirm() {
    const hoursRemaining = (Date.parse(checkIn) - Date.now()) / 3600000;
    if (hoursRemaining <= 0) {
      const msg = "The cancellation deadline has passed.";
      setError(msg);
      toast.error(msg);
      return;
    }
    const refundPercent =
      [...(policy ?? [])]
        .sort((a, b) => b.hoursBefore - a.hoursBefore)
        .find((tier) => hoursRemaining >= tier.hoursBefore)?.refundPercent ?? 0;

    setRefundEstimate(
      total === undefined
        ? null
        : {
            rawAmount: (total * refundPercent) / 100,
            percent: refundPercent,
          }
    );
    setError(null);
    setDialogOpen(true);
  }

  function handleConfirmCancel() {
    setError(null);
    startTransition(async () => {
      const res = await cancelHotelBookingAction(bookingId);
      if (!res.ok) {
        const msg = res.message || "Unable to cancel reservation.";
        setError(msg);
        toast.error(msg);
        return;
      }
      setDialogOpen(false);
      toast.success("Hotel reservation cancelled.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={isPending}
        onClick={openConfirm}
        className={cn(
          "border border-[var(--status-alert)] text-[var(--status-alert)] hover:bg-[var(--status-alert-bg)] px-5 py-2 text-xs font-semibold rounded-full cursor-pointer disabled:opacity-50",
          TACTILE_BUTTON
        )}
      >
        {isPending ? "Cancelling…" : "Cancel Reservation"}
      </button>

      {error && !dialogOpen && (
        <p
          role="alert"
          className="text-xs font-medium text-[var(--status-alert)] bg-[var(--status-alert-bg)] border border-[var(--status-alert)] px-3 py-2"
        >
          {error}
        </p>
      )}

      <EditorialConfirmDialog
        isOpen={dialogOpen}
        title="Cancel Hotel Reservation"
        description="Cancel this entire stay reservation? This action cannot be undone."
        icon={<DangerTriangleIcon className="w-5 h-5 text-[var(--status-alert)] shrink-0" />}
        confirmLabel="Confirm Cancellation"
        busyLabel="Cancelling…"
        cancelLabel="Keep Reservation"
        tone="danger"
        busy={isPending}
        error={error}
        onClose={() => setDialogOpen(false)}
        onConfirm={handleConfirmCancel}
      >
        {refundEstimate && (
          <div className="p-4 bg-[var(--panel-gray)] text-xs space-y-1 text-[var(--muted)] tabular-nums">
            <div className="font-semibold text-[var(--ink)]">Estimated Refund</div>
            <div>
              {formatPrice(refundEstimate.rawAmount, currency ?? "EGP")} ({refundEstimate.percent}% under property cancellation terms)
            </div>
          </div>
        )}
      </EditorialConfirmDialog>
    </div>
  );
}
