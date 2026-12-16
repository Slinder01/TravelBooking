"use client";

import { DangerTriangleIcon } from "@/components/ui/icons";
import { EditorialConfirmDialog } from "@/components/ui/micro-interactions";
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
  return (
    <EditorialConfirmDialog
      isOpen={isOpen}
      title="Cancel Flight Reservation"
      icon={<DangerTriangleIcon className="w-5 h-5 text-[var(--status-alert)] shrink-0" />}
      confirmLabel="Confirm Cancellation"
      busyLabel="Cancelling…"
      cancelLabel="Keep Reservation"
      tone="danger"
      busy={isCancelling}
      error={error}
      reasonLabel="Reason for Cancellation (Optional)"
      reasonPlaceholder="e.g. Change in travel plans, scheduling conflict..."
      reasonRequired={false}
      reasonMaxLength={300}
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <div className="p-4 bg-[var(--panel-gray)] text-xs space-y-1.5 text-[var(--muted)]">
        <div className="font-semibold text-[var(--ink)]">Airline Cancellation Policy</div>
        {policySnapshot.tiers && policySnapshot.tiers.length > 0 ? (
          [...policySnapshot.tiers]
            .sort((a, b) => b.hoursBefore - a.hoursBefore)
            .map((tier) => (
              <div key={tier.hoursBefore}>
                {tier.hoursBefore >= 24 && tier.hoursBefore % 24 === 0
                  ? `${tier.hoursBefore / 24}+ days before departure: `
                  : `${tier.hoursBefore}+ hours before departure: `}
                <span className="font-semibold text-[var(--ink)]">
                  {tier.refundPercentage}% refund
                </span>
              </div>
            ))
        ) : (
          <>
            <div>
              Free cancellation: Up to {policySnapshot.freeCancellationHours} hours before
              scheduled departure.
            </div>
            <div>
              Standard refund rate: {policySnapshot.refundPercentage}% of base fare and bag fees.
            </div>
          </>
        )}
      </div>
    </EditorialConfirmDialog>
  );
}
