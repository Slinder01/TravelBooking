"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  acceptFlightPolicies,
  createFlightPayment,
  fetchFlightBookingById,
  fetchFlightPayment,
  retryFlightPayment,
} from "@/lib/flight-bookings-api";
import { hasConfiguredStripeKey } from "@/lib/stripe-client";
import { FlightBookingRecord, PaymentInitResponse } from "@/types/flights";

export const HOLD_DURATION_SECONDS = 600;

function getInitialSecondsLeft(expiresAt?: string): number {
  if (!expiresAt) return HOLD_DURATION_SECONDS;
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

export function mergeBookingLegs(
  prev: FlightBookingRecord,
  latest: FlightBookingRecord
): FlightBookingRecord {
  return {
    ...latest,
    flightId:
      typeof latest.flightId === "object" && latest.flightId !== null
        ? latest.flightId
        : prev.flightId,
    returnFlightId:
      typeof latest.returnFlightId === "object" && latest.returnFlightId !== null
        ? latest.returnFlightId
        : prev.returnFlightId,
  };
}

export type CheckoutStep = "PASSENGERS" | "SEATS" | "PAYMENT";

export function useHoldCountdown(
  bookingStatus: string,
  holdExpiresAt: string | undefined,
  step: CheckoutStep
) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    bookingStatus === "EXPIRED" ? 0 : HOLD_DURATION_SECONDS
  );

  useEffect(() => {
    if (
      bookingStatus === "EXPIRED" ||
      (step === "PAYMENT" && bookingStatus === "CONFIRMED")
    ) {
      return;
    }
    const sync = () => setSecondsLeft(getInitialSecondsLeft(holdExpiresAt));
    const initialTimer = setTimeout(sync, 0);
    const interval = setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [holdExpiresAt, bookingStatus, step]);

  const isExpired = secondsLeft <= 0 || bookingStatus === "EXPIRED";
  const isUrgent = secondsLeft > 0 && secondsLeft < 120;
  const holdProgress = Math.max(0, Math.min(1, secondsLeft / HOLD_DURATION_SECONDS));
  const timeFormatted = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60
  ).padStart(2, "0")}`;

  return { isExpired, isUrgent, holdProgress, timeFormatted };
}

export function useCheckoutPaymentActions({
  bookingId,
  step,
  isExpired,
  setBooking,
  setIsSubmitting,
}: {
  bookingId: string;
  step: CheckoutStep;
  isExpired: boolean;
  setBooking: React.Dispatch<React.SetStateAction<FlightBookingRecord>>;
  setIsSubmitting: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const router = useRouter();
  const [isInitializingPayment, setIsInitializingPayment] = useState(false);
  const [paymentData, setPaymentData] = useState<PaymentInitResponse | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const autoInitAttemptedRef = useRef(false);
  const stripeConfigured = hasConfiguredStripeKey();

  useEffect(() => {
    const shouldSkip =
      !stripeConfigured ||
      step !== "PAYMENT" ||
      Boolean(paymentData?.clientSecret) ||
      isExpired ||
      autoInitAttemptedRef.current;
    if (shouldSkip) return;

    autoInitAttemptedRef.current = true;
    let cancelled = false;
    acceptFlightPolicies(bookingId)
      .then(() => createFlightPayment(bookingId))
      .then((payRes) => {
        if (!cancelled) {
          setPaymentData(payRes);
          setPaymentError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPaymentError(
            err instanceof Error ? err.message : "Unable to prepare card payment right now"
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [stripeConfigured, step, paymentData?.clientSecret, isExpired, bookingId]);

  const mergeAndRedirectIfConfirmed = (latest: FlightBookingRecord): boolean => {
    setBooking((prev) => mergeBookingLegs(prev, latest));
    if (latest.status === "CONFIRMED") {
      toast.success("Booking confirmed");
      router.push(`/bookings/flights/${latest._id}`, { transitionTypes: ["nav-forward"] });
      return true;
    }
    return false;
  };

  const handleInitializePayment = async () => {
    setIsInitializingPayment(true);
    setPaymentError(null);
    try {
      await acceptFlightPolicies(bookingId);
      setPaymentData(await createFlightPayment(bookingId));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to initialize payment session";
      setPaymentError(msg);
      toast.error(msg);
    } finally {
      setIsInitializingPayment(false);
    }
  };

  const handleRetryPayment = async () => {
    setIsInitializingPayment(true);
    setPaymentError(null);
    try {
      let nextPay: PaymentInitResponse;
      if (paymentData?.payment._id) {
        try {
          nextPay = await retryFlightPayment(paymentData.payment._id);
        } catch {
          await acceptFlightPolicies(bookingId);
          nextPay = await createFlightPayment(bookingId);
        }
      } else {
        await acceptFlightPolicies(bookingId);
        nextPay = await createFlightPayment(bookingId);
      }
      setPaymentData(nextPay);
      toast.success("Payment session refreshed");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to refresh payment session";
      setPaymentError(msg);
      toast.error(msg);
    } finally {
      setIsInitializingPayment(false);
    }
  };

  const handleStripePaymentSucceeded = async (paymentId: string) => {
    setIsSubmitting(true);
    try {
      await fetchFlightPayment(paymentId);
      let latest = await fetchFlightBookingById(bookingId);
      if (mergeAndRedirectIfConfirmed(latest)) return;

      await new Promise((resolve) => setTimeout(resolve, 1200));
      await fetchFlightPayment(paymentId);
      latest = await fetchFlightBookingById(bookingId);
      if (mergeAndRedirectIfConfirmed(latest)) return;

      toast.info("Payment authorized. Select check status if your e-ticket does not appear shortly.");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Payment succeeded, but status refresh failed"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckStatus = async () => {
    setIsSubmitting(true);
    try {
      if (paymentData?.payment._id) {
        await fetchFlightPayment(paymentData.payment._id).catch(() => null);
      }
      const latest = await fetchFlightBookingById(bookingId);
      if (!mergeAndRedirectIfConfirmed(latest)) {
        toast.info(
          `Current reservation status: ${latest.status.replace(/_/g, " ").toLowerCase()}`
        );
      }
    } catch {
      toast.error("Could not refresh reservation status");
    } finally {
      setIsSubmitting(false);
    }
  };

  const markAutoInitAttempted = useCallback(() => {
    autoInitAttemptedRef.current = true;
  }, []);

  return {
    stripeConfigured,
    paymentData,
    setPaymentData,
    paymentError,
    setPaymentError,
    isInitializingPayment,
    markAutoInitAttempted,
    handleInitializePayment,
    handleRetryPayment,
    handleStripePaymentSucceeded,
    handleCheckStatus,
  };
}
