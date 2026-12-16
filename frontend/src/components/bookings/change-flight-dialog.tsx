"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import {
  AirplaneIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  DangerCircleIcon,
  RestartIcon,
} from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { StripePaymentForm } from "@/components/bookings/stripe-payment-form";
import { useCurrency } from "@/components/providers/currency-provider";
import {
  cancelPendingFlightChange,
  changeFlightBooking,
  fetchFlightBookingById,
  fetchFlightChangeOptions,
  fetchFlightPayment,
  retryFlightPayment,
} from "@/lib/flight-bookings-api";
import { hasConfiguredStripeKey } from "@/lib/stripe-client";
import { cn } from "@/lib/utils";
import type {
  FlightBookingRecord,
  FlightChangeOption,
  FlightChangeOptionsResponse,
  PopulatedFlightSummary,
} from "@/types/flights";

interface ChangeFlightDialogProps {
  isOpen: boolean;
  booking: FlightBookingRecord;
  onClose: () => void;
  onChanged: (updatedBooking: FlightBookingRecord) => Promise<void>;
}

interface PendingPaymentSession {
  paymentId: string;
  clientSecret: string | null;
  amount: number;
  currency: string;
  holdExpiresAt?: string;
  targetOutboundLabel?: string;
  targetReturnLabel?: string;
}

function formatTimeHHmm(raw?: string): string {
  if (!raw) return "--:--";
  if (raw.includes("T")) return raw.split("T")[1].slice(0, 5);
  return raw.slice(0, 5);
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function computeCombinedFareDiff(
  options: FlightChangeOptionsResponse,
  outboundPrice: number,
  returnPrice: number
): { newTotalPrice: number; fareDifference: number } {
  const basePerPax = Math.round((outboundPrice + returnPrice) * 100) / 100;
  const infantPerPax = Math.round(basePerPax * 0.1 * 100) / 100;
  const seatedTotal = Math.round(basePerPax * options.passengerCount * 100) / 100;
  const infantTotal = Math.round(infantPerPax * (options.infantCount ?? 0) * 100) / 100;
  const baseTotal = Math.round((seatedTotal + infantTotal) * 100) / 100;
  const newTotalPrice =
    Math.round((baseTotal + (options.extraBaggageFee ?? 0)) * 100) / 100;
  const fareDifference =
    Math.round((newTotalPrice - options.currentTotalPrice) * 100) / 100;
  return { newTotalPrice, fareDifference };
}

function FareDiffBadge({
  fareDifference,
  formatPrice,
}: {
  fareDifference: number;
  formatPrice: (amount: number) => string;
}) {
  if (fareDifference > 0) {
    return (
      <span className="px-2.5 py-1 text-[11px] font-bold bg-[var(--status-hold-bg)] text-[var(--status-hold)] border border-[var(--status-hold)]/30">
        +{formatPrice(fareDifference)}
      </span>
    );
  }
  if (fareDifference < 0) {
    return (
      <span className="px-2.5 py-1 text-[11px] font-bold bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border border-[var(--status-confirmed)]/30">
        -{formatPrice(Math.abs(fareDifference))} refund
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 text-[11px] font-bold bg-[var(--panel-gray)] text-[var(--ink)] border border-[var(--rule)]">
      No extra cost
    </span>
  );
}

function FlightOptionCard({
  option,
  selected,
  onSelect,
  formatPrice,
  showLegDiff,
}: {
  option: FlightChangeOption;
  selected: boolean;
  onSelect: () => void;
  formatPrice: (amount: number) => string;
  showLegDiff: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full text-left p-4 border transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-4",
        selected
          ? "border-[var(--ink)] bg-[var(--panel-gray)]/70"
          : "border-[var(--rule)] bg-white hover:border-[var(--ink)]/50"
      )}
    >
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[var(--ink)]">
            {option.flightNumber}
          </span>
          <span className="text-[11px] text-[var(--muted)]">
            {option.departureDateLocal}
          </span>
          {option.isCurrent && (
            <span className="px-2 py-0.5 text-[10px] font-semibold bg-[var(--panel-gray)] text-[var(--muted)] border border-[var(--rule)]">
              Current flight
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)] tabular-nums">
          <span>
            {formatTimeHHmm(option.departureTimeLocal)} {option.departureAirportIata}
          </span>
          <ArrowRightIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
          <span>
            {formatTimeHHmm(option.arrivalTimeLocal)} {option.arrivalAirportIata}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1">
            <ClockIcon className="w-3 h-3" />
            {formatDuration(option.durationMinutes)}
          </span>
          <span>{option.availableSeats} seats left</span>
          <span>{formatPrice(option.cabinPrice)} / traveler</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {showLegDiff && (
          <FareDiffBadge
            fareDifference={option.fareDifference}
            formatPrice={formatPrice}
          />
        )}
        <span
          className={cn(
            "w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0",
            selected
              ? "border-[var(--ink)] bg-[var(--ink)] text-white"
              : "border-[var(--rule)] bg-white"
          )}
        >
          {selected && <CheckIcon className="w-3.5 h-3.5" />}
        </span>
      </div>
    </button>
  );
}

export function ChangeFlightDialog({
  isOpen,
  booking,
  onClose,
  onChanged,
}: ChangeFlightDialogProps) {
  const { formatPrice } = useCurrency();
  const outbound =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? (booking.flightId as PopulatedFlightSummary)
      : null;
  const returnLeg =
    typeof booking.returnFlightId === "object" && booking.returnFlightId !== null
      ? (booking.returnFlightId as PopulatedFlightSummary)
      : null;

  const isRoundTrip = Boolean(booking.returnFlightId);
  const initialOutboundDate =
    outbound?.departureDateLocal ||
    outbound?.departureTimeLocal?.slice(0, 10) ||
    getTodayIso();
  const initialReturnDate =
    returnLeg?.departureDateLocal ||
    returnLeg?.departureTimeLocal?.slice(0, 10) ||
    initialOutboundDate;

  const [date, setDate] = useState(initialOutboundDate);
  const [returnDate, setReturnDate] = useState(initialReturnDate);
  const [optionsData, setOptionsData] =
    useState<FlightChangeOptionsResponse | null>(null);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [selectedOutboundId, setSelectedOutboundId] = useState<string>(
    isRoundTrip ? (outbound?._id ?? "") : ""
  );
  const [selectedReturnId, setSelectedReturnId] = useState<string>(
    returnLeg?._id ?? ""
  );
  const [syncedOpenKey, setSyncedOpenKey] = useState<string>("");
  const currentOpenKey = isOpen
    ? `${booking._id}:${outbound?._id ?? ""}:${returnLeg?._id ?? ""}:${initialOutboundDate}:${initialReturnDate}`
    : "";
  if (isOpen && syncedOpenKey !== currentOpenKey) {
    setSyncedOpenKey(currentOpenKey);
    setDate(initialOutboundDate);
    setReturnDate(initialReturnDate);
    setSelectedOutboundId(isRoundTrip ? (outbound?._id ?? "") : "");
    setSelectedReturnId(returnLeg?._id ?? "");
  } else if (!isOpen && syncedOpenKey !== "") {
    setSyncedOpenKey("");
  }

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCancellingPending, setIsCancellingPending] = useState(false);
  const [isSettlingPayment, setIsSettlingPayment] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paymentSession, setPaymentSession] =
    useState<PendingPaymentSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const stripeConfigured = hasConfiguredStripeKey();

  const applyOptionsResponse = useCallback((res: FlightChangeOptionsResponse) => {
    setOptionsData(res);
    setSelectedOutboundId((prev) => {
      if (res.outboundOptions.some((o) => o.flightId === prev)) return prev;
      if (res.isRoundTrip) return res.currentFlightId;
      return res.outboundOptions[0]?.flightId ?? "";
    });
    if (res.isRoundTrip) {
      setSelectedReturnId((prev) => {
        if (res.returnOptions.some((o) => o.flightId === prev)) return prev;
        return res.currentReturnFlightId ?? res.returnOptions[0]?.flightId ?? "";
      });
    }
  }, []);

  const loadOptions = useCallback(
    async (targetDate: string, targetReturnDate?: string) => {
      try {
        setIsLoadingOptions(true);
        setOptionsError(null);
        const res = await fetchFlightChangeOptions(booking._id, {
          date: targetDate || undefined,
          returnDate: isRoundTrip ? targetReturnDate || undefined : undefined,
        });
        applyOptionsResponse(res);
      } catch (err: unknown) {
        setOptionsError(
          err instanceof Error ? err.message : "Could not load available flights"
        );
      } finally {
        setIsLoadingOptions(false);
      }
    },
    [booking._id, isRoundTrip, applyOptionsResponse]
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setActionError(null);
      setIsLoadingOptions(true);
      setOptionsError(null);
      fetchFlightChangeOptions(booking._id, {
        date: date || undefined,
        returnDate: isRoundTrip ? returnDate || undefined : undefined,
      })
        .then((res) => {
          if (!cancelled) {
            applyOptionsResponse(res);
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setOptionsError(
              err instanceof Error ? err.message : "Could not load available flights"
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingOptions(false);
          }
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, booking._id, date, returnDate, isRoundTrip, applyOptionsResponse]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSettlingPayment) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSettlingPayment, onClose]);

  const activeHoldExpiry =
    paymentSession?.holdExpiresAt ??
    optionsData?.pendingChange?.holdExpiresAt ??
    booking.pendingChange?.holdExpiresAt;

  useEffect(() => {
    if (!isOpen || !activeHoldExpiry) {
      return;
    }
    const update = () => {
      const now = Date.now();
      setNowMs(now);
      const diff = Math.floor(
        (new Date(activeHoldExpiry).getTime() - now) / 1000
      );
      setSecondsLeft(diff > 0 ? diff : 0);
    };
    const initialTimer = setTimeout(update, 0);
    const timer = setInterval(update, 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, [isOpen, activeHoldExpiry]);

  const displaySecondsLeft = isOpen && activeHoldExpiry ? secondsLeft : 0;

  const activeServerPending =
    optionsData?.pendingChange ?? booking.pendingChange ?? null;
  const hasUnexpiredServerPending = Boolean(
    activeServerPending &&
      new Date(activeServerPending.holdExpiresAt).getTime() > nowMs
  );

  const selectedOutboundOption = useMemo(
    () =>
      optionsData?.outboundOptions.find(
        (o) => o.flightId === selectedOutboundId
      ) ?? null,
    [optionsData, selectedOutboundId]
  );

  const selectedReturnOption = useMemo(
    () =>
      optionsData?.returnOptions.find((o) => o.flightId === selectedReturnId) ??
      null,
    [optionsData, selectedReturnId]
  );

  const computedSummary = useMemo(() => {
    if (!optionsData) return null;
    const outboundPrice = selectedOutboundOption
      ? selectedOutboundOption.cabinPrice
      : selectedOutboundId === optionsData.currentFlightId
        ? optionsData.currentOutboundPrice
        : null;
    if (outboundPrice === null) return null;

    const returnPrice = optionsData.isRoundTrip
      ? selectedReturnOption
        ? selectedReturnOption.cabinPrice
        : selectedReturnId === optionsData.currentReturnFlightId
          ? optionsData.currentReturnPrice
          : null
      : 0;
    if (returnPrice === null) return null;

    return computeCombinedFareDiff(optionsData, outboundPrice, returnPrice);
  }, [
    optionsData,
    selectedOutboundOption,
    selectedOutboundId,
    selectedReturnOption,
    selectedReturnId,
  ]);

  const isNoOpSelection = useMemo(() => {
    if (!optionsData) return true;
    const outSame = selectedOutboundId === optionsData.currentFlightId;
    if (!optionsData.isRoundTrip) return !selectedOutboundId || outSame;
    const retSame =
      !selectedReturnId || selectedReturnId === optionsData.currentReturnFlightId;
    return outSame && retSame;
  }, [optionsData, selectedOutboundId, selectedReturnId]);

  const invalidRoundTripOrder = useMemo(() => {
    if (!optionsData?.isRoundTrip) return false;
    const outArr =
      selectedOutboundOption?.arrivalTimeUtc ?? outbound?.arrivalTimeUtc;
    const retDep =
      selectedReturnOption?.departureTimeUtc ?? returnLeg?.departureTimeUtc;
    if (!outArr || !retDep) return false;
    return new Date(retDep).getTime() <= new Date(outArr).getTime();
  }, [
    optionsData,
    selectedOutboundOption,
    selectedReturnOption,
    outbound,
    returnLeg,
  ]);

  const handleConfirmSelection = async () => {
    if (!optionsData || isNoOpSelection || invalidRoundTripOrder) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      const res = await changeFlightBooking(booking._id, {
        newFlightId: selectedOutboundId || optionsData.currentFlightId,
        ...(optionsData.isRoundTrip && selectedReturnId
          ? { newReturnFlightId: selectedReturnId }
          : {}),
      });

      if (res.mode === "immediate" || res.mode === "refunded") {
        toast.success(
          res.mode === "refunded" && res.refundAmount
            ? `Flight updated. Refund of ${formatPrice(res.refundAmount)} initiated.`
            : "Your flight has been updated.",
          { id: "change-flight-status" }
        );
        setPaymentSession(null);
        await onChanged(res.booking);
        onClose();
        return;
      }

      if (res.mode === "payment_required" && res.payment) {
        setPaymentSession({
          paymentId: res.payment._id,
          clientSecret: res.clientSecret ?? null,
          amount: res.fareDifference,
          currency: res.payment.currency || optionsData.currency || "EGP",
          holdExpiresAt: res.booking.pendingChange?.holdExpiresAt,
          targetOutboundLabel: selectedOutboundOption
            ? `${selectedOutboundOption.flightNumber} · ${selectedOutboundOption.departureDateLocal} ${formatTimeHHmm(selectedOutboundOption.departureTimeLocal)}`
            : undefined,
          targetReturnLabel: selectedReturnOption
            ? `${selectedReturnOption.flightNumber} · ${selectedReturnOption.departureDateLocal} ${formatTimeHHmm(selectedReturnOption.departureTimeLocal)}`
            : undefined,
        });
        await onChanged(res.booking);
        toast.info(
          "New seats held for 10 minutes. Complete fare difference payment to confirm.",
          { id: "change-flight-status" }
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not change flight";
      setActionError(msg);
      toast.error(msg, { id: "change-flight-status" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelPending = async () => {
    try {
      setIsCancellingPending(true);
      setActionError(null);
      const res = await cancelPendingFlightChange(booking._id);
      setPaymentSession(null);
      toast.success("Pending flight change cancelled. Original flight kept.", {
        id: "change-flight-status",
      });
      await onChanged(res.booking);
      await loadOptions(date, isRoundTrip ? returnDate : undefined);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not cancel pending flight change";
      setActionError(msg);
      toast.error(msg, { id: "change-flight-status" });
    } finally {
      setIsCancellingPending(false);
    }
  };

  const handlePaymentSucceeded = async (paymentId: string) => {
    setIsSettlingPayment(true);
    setActionError(null);
    const getFlightRefId = (ref: FlightBookingRecord["flightId"] | FlightBookingRecord["returnFlightId"]) =>
      typeof ref === "object" && ref !== null ? ref._id : (ref ?? "");
    const previousOutboundId = getFlightRefId(booking.flightId);
    const previousReturnId = getFlightRefId(booking.returnFlightId);
    try {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const pay = await fetchFlightPayment(paymentId);
        if (pay.status === "succeeded") {
          const refreshed = await fetchFlightBookingById(booking._id);
          toast.success("Fare difference paid. Your flight has been updated.", {
            id: "change-flight-status",
          });
          setPaymentSession(null);
          await onChanged(refreshed);
          onClose();
          return;
        }
        if (pay.status === "failed" || pay.status === "refunded") {
          setActionError(
            pay.failureReason ||
              "Payment could not finalize the flight change. Any charge was refunded and your original flight remains confirmed."
          );
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      const latest = await fetchFlightBookingById(booking._id);
      const latestOutboundId = getFlightRefId(latest.flightId);
      const latestReturnId = getFlightRefId(latest.returnFlightId);
      const flightActuallyChanged =
        latestOutboundId !== previousOutboundId ||
        latestReturnId !== previousReturnId;
      if (!latest.pendingChange) {
        setPaymentSession(null);
        await onChanged(latest);
        if (flightActuallyChanged) {
          toast.success("Your flight has been updated.", {
            id: "change-flight-status",
          });
          onClose();
        } else {
          const msg =
            "The pending flight change expired or could not be finalized. Your original flight remains confirmed.";
          setActionError(msg);
          toast.error(msg);
        }
        return;
      }
      toast.info(
        "Payment authorized and processing. Refresh this page shortly to see your updated e-ticket.",
        { id: "change-flight-status" }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to verify payment settlement";
      setActionError(msg);
      toast.error(msg, { id: "change-flight-status" });
    } finally {
      setIsSettlingPayment(false);
    }
  };

  const handleRetryPayment = async () => {
    const pid =
      paymentSession?.paymentId ?? activeServerPending?.paymentId ?? null;
    if (!pid) return;
    try {
      setActionError(null);
      const retried = await retryFlightPayment(pid);
      setPaymentSession((prev) => ({
        paymentId: retried.payment._id,
        clientSecret: retried.clientSecret ?? null,
        amount: retried.payment.amount,
        currency: retried.payment.currency || prev?.currency || "EGP",
        holdExpiresAt: prev?.holdExpiresAt ?? activeServerPending?.holdExpiresAt,
        targetOutboundLabel: prev?.targetOutboundLabel,
        targetReturnLabel: prev?.targetReturnLabel,
      }));
      toast.success("Payment session refreshed", {
        id: "change-flight-status",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not refresh payment session";
      setActionError(msg);
      toast.error(msg, { id: "change-flight-status" });
    }
  };

  const countdownFormatted = `${String(Math.floor(displaySecondsLeft / 60)).padStart(2, "0")}:${String(
    displaySecondsLeft % 60
  ).padStart(2, "0")}`;

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          role="dialog"
          aria-modal="true"
          aria-label="Change Flight"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSettlingPayment) onClose();
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto print:hidden"
        >
          <m.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-2xl bg-white border border-[var(--rule)] rounded-none rounded-br-[25px] p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-6 tabular-nums"
          >
            <button
              type="button"
              aria-label="Close change flight dialog"
              disabled={isSettlingPayment}
              onClick={onClose}
              className="absolute top-5 right-5 w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--ink)] transition-colors cursor-pointer disabled:opacity-40"
            >
              <CloseIcon className="w-4 h-4" />
            </button>

            <div className="space-y-1 pr-10">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--terracotta)]">
                <AirplaneIcon className="w-3.5 h-3.5" />
                <span>Modify Itinerary</span>
              </div>
              <h2 className="text-xl font-bold text-[var(--ink)]">
                Change Flight Date or Departure
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Available on the same airline, route (
                {outbound
                  ? `${outbound.departureAirportIata} → ${outbound.arrivalAirportIata}`
                  : "Original route"}
                ), and cabin ({booking.cabinClass}).
              </p>
            </div>

            {actionError && (
              <div
                role="alert"
                className="p-3.5 bg-[var(--status-alert-bg)] border border-[var(--status-alert)] text-xs text-[var(--status-alert)] flex items-start gap-2"
              >
                <DangerCircleIcon className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            {/* Payment Step for fareDifference > 0 */}
            {paymentSession ? (
              <div className="space-y-5">
                <div className="p-4 bg-[var(--panel-gray)] border border-[var(--rule)] space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[var(--ink)]">
                      Fare Difference Payment Required
                    </span>
                    {displaySecondsLeft > 0 && (
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--status-hold)]">
                        <ClockIcon className="w-3.5 h-3.5" />
                        Hold expires in {countdownFormatted}
                      </span>
                    )}
                  </div>
                  {paymentSession.targetOutboundLabel && (
                    <div className="text-[var(--muted)]">
                      New outbound:{" "}
                      <span className="font-semibold text-[var(--ink)]">
                        {paymentSession.targetOutboundLabel}
                      </span>
                    </div>
                  )}
                  {paymentSession.targetReturnLabel && (
                    <div className="text-[var(--muted)]">
                      New return:{" "}
                      <span className="font-semibold text-[var(--ink)]">
                        {paymentSession.targetReturnLabel}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[var(--rule)] text-sm font-bold text-[var(--ink)]">
                    <span>Amount due now</span>
                    <span>{formatPrice(paymentSession.amount)}</span>
                  </div>
                  <p className="text-[11px] text-[var(--muted)]">
                    Your original confirmed flight remains untouched until this payment settles.
                  </p>
                </div>

                {stripeConfigured && paymentSession.clientSecret ? (
                  <StripePaymentForm
                    clientSecret={paymentSession.clientSecret}
                    paymentId={paymentSession.paymentId}
                    amount={paymentSession.amount}
                    currency={paymentSession.currency}
                    disabled={isSettlingPayment || displaySecondsLeft === 0}
                    onPaymentSucceeded={handlePaymentSucceeded}
                    onRetryPayment={handleRetryPayment}
                  />
                ) : (
                  <div className="p-4 border border-[var(--rule)] text-xs text-[var(--muted)] space-y-3">
                    <p>
                      Card checkout is not available in this browser configuration.
                    </p>
                    <button
                      type="button"
                      onClick={() => handlePaymentSucceeded(paymentSession.paymentId)}
                      disabled={isSettlingPayment}
                      className="px-5 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] cursor-pointer disabled:opacity-50"
                    >
                      {isSettlingPayment ? "Checking payment..." : "Check Payment Status"}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-[var(--rule)]">
                  <button
                    type="button"
                    disabled={isCancellingPending || isSettlingPayment}
                    onClick={handleCancelPending}
                    className="text-xs font-semibold text-[var(--status-alert)] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {isCancellingPending
                      ? "Cancelling pending change..."
                      : "Cancel pending change & keep original flight"}
                  </button>
                </div>
              </div>
            ) : hasUnexpiredServerPending && activeServerPending ? (
              <div className="space-y-4">
                <div className="p-4 bg-[var(--status-hold-bg)] border border-[var(--status-hold)]/40 text-xs space-y-2">
                  <div className="flex items-center justify-between font-bold text-[var(--status-hold)]">
                    <span>Pending flight change awaiting payment</span>
                    {displaySecondsLeft > 0 && <span>{countdownFormatted} left</span>}
                  </div>
                  <p className="text-[var(--ink)]">
                    A fare difference of{" "}
                    <strong>{formatPrice(activeServerPending.fareDifference)}</strong>{" "}
                    is currently held for your requested flight change. Cancel the pending change below to choose a different flight.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3">
                  {activeServerPending.paymentId && (
                    <button
                      type="button"
                      onClick={handleRetryPayment}
                      className={cn(
                        "px-5 py-2.5 border border-[var(--ink)] text-xs font-semibold text-[var(--ink)] rounded-full hover:bg-[var(--panel-gray)] cursor-pointer",
                        TACTILE_BUTTON
                      )}
                    >
                      Resume Payment Session
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isCancellingPending}
                    onClick={handleCancelPending}
                    className={cn(
                      "px-5 py-2.5 bg-[var(--status-alert)] text-white text-xs font-semibold rounded-full hover:opacity-90 cursor-pointer disabled:opacity-50",
                      TACTILE_BUTTON
                    )}
                  >
                    {isCancellingPending
                      ? "Cancelling..."
                      : "Cancel Pending Change"}
                  </button>
                </div>
              </div>
            ) : (
              /* Step 1: Date & Alternative Flight Selection */
              <div className="space-y-5">
                <div
                  className={cn(
                    "grid gap-4",
                    isRoundTrip ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
                  )}
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="change-flight-outbound-date"
                      className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]"
                    >
                      New Outbound Date
                    </label>
                    <EditorialDatePicker
                      id="change-flight-outbound-date"
                      value={date}
                      onChange={(nextDate) => {
                        setDate(nextDate);
                        if (isRoundTrip && returnDate && nextDate && returnDate < nextDate) {
                          setReturnDate(nextDate);
                        }
                      }}
                      label="New Outbound Date"
                      placeholder="Select outbound date"
                      allowPastDates={false}
                    />
                  </div>

                  {isRoundTrip && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="change-flight-return-date"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]"
                      >
                        New Return Date
                      </label>
                      <EditorialDatePicker
                        id="change-flight-return-date"
                        value={returnDate}
                        onChange={setReturnDate}
                        minDate={date || undefined}
                        label="New Return Date"
                        placeholder="Select return date"
                        allowPastDates={false}
                      />
                    </div>
                  )}
                </div>

                {isLoadingOptions ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--muted)]">
                    <RestartIcon className="w-4 h-4 animate-spin" />
                    <span>Searching eligible flights...</span>
                  </div>
                ) : optionsError ? (
                  <div className="p-4 border border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-xs text-[var(--status-alert)]">
                    {optionsError}
                  </div>
                ) : optionsData ? (
                  <div className="space-y-5">
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                        Outbound Options ({outbound?.departureAirportIata} →{" "}
                        {outbound?.arrivalAirportIata})
                      </div>
                      {optionsData.outboundOptions.length === 0 ? (
                        <div className="p-5 border border-[var(--rule)] bg-[var(--panel-gray)]/50 text-xs text-[var(--muted)] text-center">
                          No alternative flights found on {date} with available{" "}
                          {booking.cabinClass} seats. Try another date.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {optionsData.outboundOptions.map((opt) => (
                            <FlightOptionCard
                              key={opt.flightId}
                              option={opt}
                              selected={selectedOutboundId === opt.flightId}
                              onSelect={() => setSelectedOutboundId(opt.flightId)}
                              formatPrice={formatPrice}
                              showLegDiff={!optionsData.isRoundTrip}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {optionsData.isRoundTrip && (
                      <div className="space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                          Return Options ({returnLeg?.departureAirportIata} →{" "}
                          {returnLeg?.arrivalAirportIata})
                        </div>
                        {optionsData.returnOptions.length === 0 ? (
                          <div className="p-5 border border-[var(--rule)] bg-[var(--panel-gray)]/50 text-xs text-[var(--muted)] text-center">
                            No eligible return flights found on {returnDate}. Try another return date.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {optionsData.returnOptions.map((opt) => (
                              <FlightOptionCard
                                key={opt.flightId}
                                option={opt}
                                selected={selectedReturnId === opt.flightId}
                                onSelect={() => setSelectedReturnId(opt.flightId)}
                                formatPrice={formatPrice}
                                showLegDiff={false}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {invalidRoundTripOrder && (
                      <div className="p-3 bg-[var(--status-alert-bg)] border border-[var(--status-alert)] text-xs text-[var(--status-alert)]">
                        Selected return flight must depart after the selected outbound flight arrives.
                      </div>
                    )}

                    {computedSummary && !isNoOpSelection && !invalidRoundTripOrder && (
                      <div className="p-4 bg-[var(--panel-gray)] border border-[var(--rule)] space-y-2 text-xs">
                        <div className="flex justify-between text-[var(--muted)]">
                          <span>Original paid total</span>
                          <span>{formatPrice(optionsData.currentTotalPrice)}</span>
                        </div>
                        <div className="flex justify-between text-[var(--muted)]">
                          <span>Updated total (incl. baggage)</span>
                          <span className="font-semibold text-[var(--ink)]">
                            {formatPrice(computedSummary.newTotalPrice)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[var(--rule)]">
                          <span className="font-bold text-[var(--ink)]">
                            Fare difference
                          </span>
                          <FareDiffBadge
                            fareDifference={computedSummary.fareDifference}
                            formatPrice={formatPrice}
                          />
                        </div>
                        <p className="text-[11px] text-[var(--muted)] pt-1">
                          Previously assigned seats on changed flight legs will be cleared so you can pick new seats after confirmation.
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[var(--rule)]">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2.5 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] cursor-pointer"
                      >
                        Keep Current Flight
                      </button>
                      <button
                        type="button"
                        disabled={
                          isSubmitting ||
                          isNoOpSelection ||
                          invalidRoundTripOrder ||
                          !computedSummary
                        }
                        onClick={handleConfirmSelection}
                        className={cn(
                          "px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] cursor-pointer disabled:opacity-45 inline-flex items-center gap-2",
                          TACTILE_BUTTON
                        )}
                      >
                        {isSubmitting && (
                          <RestartIcon className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {isSubmitting
                            ? "Updating..."
                            : computedSummary && computedSummary.fareDifference > 0
                              ? `Continue to Pay ${formatPrice(computedSummary.fareDifference)}`
                              : computedSummary && computedSummary.fareDifference < 0
                                ? `Confirm Change & Refund ${formatPrice(Math.abs(computedSummary.fareDifference))}`
                                : "Confirm Flight Change"}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
