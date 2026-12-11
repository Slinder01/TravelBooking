"use client";

import { useEffect, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import { CloseIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { BookingPolicySnapshot } from "@/types/flights";

interface CancelBookingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void>;
  policySnapshot: BookingPolicySnapshot;
  isCancelling: boolean;
  error?: string;
}

export function CancelBookingDialog({
  isOpen,
  onClose,
  onConfirm,
  policySnapshot,
  isCancelling,
  error,
}: CancelBookingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const lenis = useLenis();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      lenis?.stop();
    } else {
      if (dialog.open) dialog.close();
      lenis?.start();
    }

    return () => {
      lenis?.start();
    };
  }, [isOpen, lenis]);

  const handleConfirm = async () => {
    await onConfirm(reason.trim() || undefined);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cancel-dialog-title"
      data-lenis-prevent
      onClose={onClose}
      className="backdrop:bg-black/40 backdrop:backdrop-blur-sm p-0 bg-transparent rounded-none rounded-br-[25px] max-w-lg w-[calc(100%-2rem)] mx-auto border-none outline-none"
    >
      <div className="bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] p-6 sm:p-8 space-y-5 text-left">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)]">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="w-5 h-5 text-[var(--status-alert)]" />
            <h2 id="cancel-dialog-title" className="text-base font-bold text-[var(--ink)]">Cancel Flight Reservation</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-[var(--panel-gray)] text-xs space-y-1.5 text-[var(--muted)]">
          <div className="font-semibold text-[var(--ink)]">Airline Cancellation Policy</div>
          <div>Free cancellation: Up to {policySnapshot.freeCancellationHours} hours before scheduled departure.</div>
          <div>Standard refund rate: {policySnapshot.refundPercentage}% of base fare and bag fees.</div>
        </div>

        <div>
          <label htmlFor="cancel-reason" className="block text-xs font-semibold text-[var(--ink)] mb-1">
            Reason for Cancellation (Optional)
          </label>
          <textarea
            id="cancel-reason"
            rows={3}
            maxLength={300}
            value={reason}
            disabled={isCancelling}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Change in travel plans, scheduling conflict..."
            className="w-full px-3 py-2 text-xs border border-[var(--rule)] focus:border-[var(--ink)] rounded-none bg-white text-[var(--ink)] outline-none resize-none"
          />
          <div className="text-[10px] text-[var(--muted)] text-right mt-1">{reason.length}/300 characters</div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[var(--status-alert)] font-medium p-2.5 bg-[var(--status-alert-bg)] border border-[var(--status-alert)]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={isCancelling}
            onClick={onClose}
            className="px-5 py-2.5 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:bg-[var(--panel-gray)] cursor-pointer"
          >
            Keep Reservation
          </button>
          <button
            type="button"
            disabled={isCancelling}
            onClick={handleConfirm}
            className="px-6 py-2.5 bg-[var(--status-alert)] text-white text-xs font-semibold rounded-full hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {isCancelling ? "Processing..." : "Confirm Cancellation"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
