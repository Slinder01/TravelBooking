"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import { PassengerFormList } from "@/components/bookings/passenger-form-list";
import { CheckoutSummarySidebar } from "@/components/bookings/checkout-summary-sidebar";
import {
  hasConfiguredStripeKey,
  StripePaymentForm,
} from "@/components/bookings/stripe-payment-form";
import {
  acceptFlightPolicies,
  createFlightPayment,
  fetchFlightBookingById,
  fetchFlightPayment,
  retryFlightPayment,
  submitFlightBooking,
  updateFlightBooking,
} from "@/lib/flight-bookings-api";
import { getLastFlightSearchHref } from "@/lib/flight-search-persistence";
import {
  FlightBookingRecord,
  PassengerInput,
  PaymentInitResponse,
} from "@/types/flights";
import { cn, formatCurrency } from "@/lib/utils";

interface CheckoutClientProps {
  initialBooking: FlightBookingRecord;
}

const HOLD_DURATION_SECONDS = 900;

function getInitialSecondsLeft(expiresAt?: string): number {
  if (!expiresAt) return HOLD_DURATION_SECONDS;
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

interface PassengerFormItem extends PassengerInput {
  formKey: string;
}

export function CheckoutClient({ initialBooking }: CheckoutClientProps) {
  const router = useRouter();
  const lenis = useLenis();
  const [booking, setBooking] = useState<FlightBookingRecord>(initialBooking);
  const [step, setStep] = useState<"PASSENGERS" | "PAYMENT">(
    initialBooking.status === "PENDING_PAYMENT" ? "PAYMENT" : "PASSENGERS"
  );
  const [passengers, setPassengers] = useState<PassengerFormItem[]>(() =>
    Array.from({ length: initialBooking.passengerCount }, (_, i) => ({
      formKey: `p-seat-${i + 1}-${initialBooking._id.slice(-6)}`,
      firstName: initialBooking.passengers?.[i]?.firstName || "",
      lastName: initialBooking.passengers?.[i]?.lastName || "",
      passportNumber: initialBooking.passengers?.[i]?.passportNumber || "",
      dateOfBirth: initialBooking.passengers?.[i]?.dateOfBirth || "",
      nationality: initialBooking.passengers?.[i]?.nationality || "",
    }))
  );
  const [extraBaggageKg, setExtraBaggageKg] = useState<number>(
    initialBooking.extraBaggageKg || 0
  );
  const [acceptPolicies, setAcceptPolicies] = useState<boolean>(
    Boolean(
      initialBooking.acceptPolicies ||
        initialBooking.policySnapshot?.acceptedAt ||
        initialBooking.status === "PENDING_PAYMENT"
    )
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [policyError, setPolicyError] = useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInitializingPayment, setIsInitializingPayment] = useState(false);
  const [paymentData, setPaymentData] = useState<PaymentInitResponse | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const autoInitAttemptedRef = useRef(false);
  const stripeConfigured = hasConfiguredStripeKey();

  const [secondsLeft, setSecondsLeft] = useState<number>(
    initialBooking.status === "EXPIRED" ? 0 : HOLD_DURATION_SECONDS
  );

  useEffect(() => {
    if (
      booking.status === "EXPIRED" ||
      (step === "PAYMENT" && booking.status === "CONFIRMED")
    ) {
      return;
    }

    const syncFromClock = () => {
      setSecondsLeft(getInitialSecondsLeft(booking.holdExpiresAt));
    };

    const initialTimer = setTimeout(syncFromClock, 0);
    const interval = setInterval(syncFromClock, 1000);
    document.addEventListener("visibilitychange", syncFromClock);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", syncFromClock);
    };
  }, [booking.holdExpiresAt, booking.status, step]);

  const isExpired = secondsLeft <= 0 || booking.status === "EXPIRED";

  useEffect(() => {
    if (
      !stripeConfigured ||
      step !== "PAYMENT" ||
      paymentData?.clientSecret ||
      isExpired ||
      autoInitAttemptedRef.current
    ) {
      return;
    }

    autoInitAttemptedRef.current = true;
    let cancelled = false;

    (async () => {
      try {
        await acceptFlightPolicies(booking._id);
        const payRes = await createFlightPayment(booking._id);
        if (!cancelled) {
          setPaymentData(payRes);
          setPaymentError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setPaymentError(
            err instanceof Error
              ? err.message
              : "Unable to prepare card payment right now"
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [stripeConfigured, step, paymentData?.clientSecret, isExpired, booking._id]);
  const isUrgent = secondsLeft > 0 && secondsLeft < 120;
  const holdProgress = Math.max(
    0,
    Math.min(1, secondsLeft / HOLD_DURATION_SECONDS)
  );
  const timeFormatted = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60
  ).padStart(2, "0")}`;

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    const todayIso = new Date().toISOString().slice(0, 10);
    passengers.forEach((p, idx) => {
      if (!p.firstName.trim()) newErrors[`${idx}.firstName`] = "Enter first name as shown on passport";
      if (!p.lastName.trim()) newErrors[`${idx}.lastName`] = "Enter last name as shown on passport";
      if (!p.passportNumber.trim()) newErrors[`${idx}.passportNumber`] = "Enter a valid passport number";
      if (!p.dateOfBirth) newErrors[`${idx}.dateOfBirth`] = "Select date of birth";
      else if (p.dateOfBirth > todayIso) newErrors[`${idx}.dateOfBirth`] = "Date of birth cannot be in the future";
    });
    setErrors(newErrors);

    const firstErrorKey = Object.keys(newErrors)[0];
    if (firstErrorKey) {
      const el = document.querySelector<HTMLElement>(
        `[data-field-key="${firstErrorKey}"]`
      );
      if (el) {
        if (lenis) {
          lenis.scrollTo(el, { offset: -120 });
        } else {
          el.scrollIntoView({ block: "center" });
        }
        const focusable = el.matches("input, button")
          ? el
          : el.querySelector<HTMLElement>("input, button");
        focusable?.focus({ preventScroll: true });
      }
    }

    if (!acceptPolicies) {
      setPolicyError("Accept carrier terms and cancellation policies to continue");
      return false;
    }
    setPolicyError(undefined);
    return Object.keys(newErrors).length === 0;
  };

  const handlePassengerChange = (idx: number, updated: PassengerInput) => {
    setPassengers((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, ...updated } : p))
    );
    // Clear individual field errors as soon as the traveler edits them
    setErrors((prev) => {
      const next = { ...prev };
      if (updated.firstName.trim()) delete next[`${idx}.firstName`];
      if (updated.lastName.trim()) delete next[`${idx}.lastName`];
      if (updated.passportNumber.trim()) delete next[`${idx}.passportNumber`];
      if (updated.dateOfBirth) delete next[`${idx}.dateOfBirth`];
      return next;
    });
  };

  const handlePassengerSubmit = async () => {
    if (!validate()) {
      toast.error("Complete required passenger details", {
        description: "Review the highlighted fields before continuing to payment.",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const isPendingUpdate = booking.status === "PENDING_PAYMENT";
      const updated = isPendingUpdate
        ? await updateFlightBooking(booking._id, {
            passengers,
            extraBaggageKg,
            acceptPolicies: true,
          })
        : await submitFlightBooking({
            holdId: booking._id,
            passengers,
            extraBaggageKg,
            acceptPolicies: true,
          });
      setBooking((prev) => ({
        ...updated,
        flightId:
          typeof updated.flightId === "object" && updated.flightId !== null
            ? updated.flightId
            : prev.flightId,
        returnFlightId:
          typeof updated.returnFlightId === "object" && updated.returnFlightId !== null
            ? updated.returnFlightId
            : prev.returnFlightId,
      }));
      toast.success(
        isPendingUpdate ? "Booking details updated" : "Passenger details saved",
        {
          description: "Your seats remain locked while you complete payment.",
        }
      );
      autoInitAttemptedRef.current = true;
      setPaymentError(null);
      setStep("PAYMENT");

      try {
        await acceptFlightPolicies(updated._id);
        if (stripeConfigured) {
          const payRes = await createFlightPayment(updated._id);
          setPaymentData(payRes);
        }
      } catch (payErr: unknown) {
        const msg =
          payErr instanceof Error
            ? payErr.message
            : "Unable to prepare card payment right now";
        setPaymentError(msg);
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save booking details"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInitializePayment = async () => {
    try {
      setIsInitializingPayment(true);
      setPaymentError(null);
      await acceptFlightPolicies(booking._id);
      const payRes = await createFlightPayment(booking._id);
      setPaymentData(payRes);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to initialize payment session";
      setPaymentError(msg);
      toast.error(msg);
    } finally {
      setIsInitializingPayment(false);
    }
  };

  const handleRetryPayment = async () => {
    try {
      setIsInitializingPayment(true);
      setPaymentError(null);
      let nextPay: PaymentInitResponse;
      if (paymentData?.payment._id) {
        try {
          nextPay = await retryFlightPayment(paymentData.payment._id);
        } catch {
          await acceptFlightPolicies(booking._id);
          nextPay = await createFlightPayment(booking._id);
        }
      } else {
        await acceptFlightPolicies(booking._id);
        nextPay = await createFlightPayment(booking._id);
      }
      setPaymentData(nextPay);
      toast.success("Payment session refreshed");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Unable to refresh payment session";
      setPaymentError(msg);
      toast.error(msg);
    } finally {
      setIsInitializingPayment(false);
    }
  };

  const mergeAndRedirectIfConfirmed = (latest: FlightBookingRecord): boolean => {
    setBooking((prev) => ({
      ...latest,
      flightId:
        typeof latest.flightId === "object" && latest.flightId !== null
          ? latest.flightId
          : prev.flightId,
      returnFlightId:
        typeof latest.returnFlightId === "object" &&
        latest.returnFlightId !== null
          ? latest.returnFlightId
          : prev.returnFlightId,
    }));
    if (latest.status === "CONFIRMED") {
      toast.success("Booking confirmed");
      router.push(`/bookings/flights/${latest._id}`, {
        transitionTypes: ["nav-forward"],
      });
      return true;
    }
    return false;
  };

  const handleStripePaymentSucceeded = async (paymentId: string) => {
    try {
      setIsSubmitting(true);
      await fetchFlightPayment(paymentId);
      let latest = await fetchFlightBookingById(booking._id);
      if (mergeAndRedirectIfConfirmed(latest)) return;

      await new Promise((resolve) => setTimeout(resolve, 1200));
      await fetchFlightPayment(paymentId);
      latest = await fetchFlightBookingById(booking._id);
      if (mergeAndRedirectIfConfirmed(latest)) return;

      toast.info(
        "Payment authorized. Select check status if your e-ticket does not appear shortly."
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Payment succeeded, but status refresh failed"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckStatus = async () => {
    try {
      setIsSubmitting(true);
      if (paymentData?.payment._id) {
        await fetchFlightPayment(paymentData.payment._id).catch(() => null);
      }
      const latest = await fetchFlightBookingById(booking._id);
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

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] pt-8 pb-20 space-y-8">
      {/* Unified Top Bar: Back Link, 2-Step Rail, Hold Timer & Progress Line */}
      <div className="relative pb-5 border-b border-[var(--rule)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() =>
              router.push(getLastFlightSearchHref(), { transitionTypes: ["nav-back"] })
            }
            className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer group"
          >
            <span className="w-9 h-9 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] group-hover:bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] transition-colors">
              <ArrowLeftIcon className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
            </span>
            <span>Back to flights</span>
          </button>

          {/* 2-Step Progress Rail */}
          <nav
            aria-label="Checkout progress"
            className="flex items-center gap-6 sm:gap-8 order-3 sm:order-2 w-full sm:w-auto pt-2 sm:pt-0"
          >
            <button
              type="button"
              onClick={() => step === "PAYMENT" && setStep("PASSENGERS")}
              className={cn(
                "relative pb-2 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors",
                step === "PASSENGERS"
                  ? "text-[var(--ink)]"
                  : "text-[var(--status-confirmed)] hover:text-[var(--ink)] cursor-pointer"
              )}
            >
              <span
                className={cn(
                  "w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums transition-colors",
                  step === "PAYMENT"
                    ? "bg-[var(--status-confirmed)] text-white"
                    : "bg-[var(--ink)] text-white"
                )}
              >
                {step === "PAYMENT" ? <CheckIcon className="w-3 h-3" /> : "1"}
              </span>
              <span>Passenger details</span>
              {step === "PASSENGERS" && (
                <m.span
                  layoutId="checkoutActiveStep"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--ink)]"
                />
              )}
            </button>

            <span className="w-5 h-px bg-[var(--rule)] hidden sm:block" aria-hidden="true" />

            <div
              className={cn(
                "relative pb-2 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors",
                step === "PAYMENT" ? "text-[var(--ink)]" : "text-[var(--muted)]"
              )}
            >
              <span
                className={cn(
                  "w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums transition-colors",
                  step === "PAYMENT"
                    ? "bg-[var(--ink)] text-white"
                    : "bg-[var(--panel-gray)] text-[var(--muted)] border border-[var(--rule)]"
                )}
              >
                2
              </span>
              <span>Payment &amp; confirmation</span>
              {step === "PAYMENT" && (
                <m.span
                  layoutId="checkoutActiveStep"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--ink)]"
                />
              )}
            </div>
          </nav>

          {/* Active Seat Hold Countdown Pill */}
          <div
            className={cn(
              "order-2 sm:order-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold tabular-nums transition-colors duration-300",
              isExpired || isUrgent
                ? "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]"
                : "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]"
            )}
          >
            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{isExpired ? "Hold expired" : `Seats held · ${timeFormatted}`}</span>
          </div>
        </div>

        {/* Hairline 2px Live Hold Progress Track */}
        <div
          aria-hidden="true"
          className="absolute left-0 right-0 -bottom-px h-[2px] bg-transparent overflow-hidden pointer-events-none"
        >
          <m.div
            animate={{ scaleX: isExpired ? 0 : holdProgress }}
            transition={{ duration: 0.9, ease: "linear" }}
            style={{ transformOrigin: "left center" }}
            className={cn(
              "h-full w-full transition-colors duration-300",
              isUrgent ? "bg-[var(--status-alert)]" : "bg-[var(--terracotta)]"
            )}
          />
        </div>
      </div>

      {/* Expired Hold Alert */}
      <AnimatePresence initial={false}>
        {isExpired && (
          <m.div
            role="alert"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="p-5 sm:p-6 bg-[var(--status-alert-bg)] border border-[var(--status-alert)] rounded-none rounded-br-[25px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div>
              <h2 className="text-sm font-bold text-[var(--status-alert)]">
                Your seat hold has expired
              </h2>
              <p className="text-xs text-[var(--ink)] mt-1">
                Held inventory is released after 15 minutes so seats remain available to other travelers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push(getLastFlightSearchHref())}
              className="h-11 px-6 bg-[var(--ink)] text-white text-xs font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors cursor-pointer flex-shrink-0"
            >
              Search flights
            </button>
          </m.div>
        )}
      </AnimatePresence>

      {/* Main 2-Column Editorial Checkout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-[60px] items-start">
        <div className="lg:col-span-8">
          <AnimatePresence mode="wait" initial={false}>
            {step === "PASSENGERS" ? (
              <m.div
                key="step-passengers"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <PassengerFormList
                  passengers={passengers}
                  onChange={handlePassengerChange}
                  errors={errors}
                  disabled={isExpired || isSubmitting}
                />
              </m.div>
            ) : (
              <m.div
                key="step-payment"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="border border-[var(--rule)] rounded-none rounded-br-[25px] p-6 sm:p-8 bg-white space-y-6 tabular-nums"
              >
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-[var(--rule)]">
                  <div>
                    <h1 className="text-[24px] sm:text-[28px] font-bold text-[var(--ink)] tracking-[-0.02em] leading-tight">
                      Payment authorization
                    </h1>
                    <p className="text-xs text-[var(--muted)] mt-1">
                      Booking reference:{" "}
                      <span className="font-bold text-[var(--ink)]">
                        {booking.bookingReference || paymentData?.payment._id}
                      </span>
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] flex items-center justify-center flex-shrink-0">
                    <ShieldCheckIcon className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-5 bg-[var(--panel-gray)]/55 border border-[var(--rule)] space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[var(--muted)]">
                      Amount due
                    </span>
                    <span className="text-2xl font-bold text-[var(--ink)] tracking-[-0.02em]">
                      {formatCurrency(booking.priceBreakdown.totalPrice)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    Your passenger details and fare terms are locked under your active hold. Once payment clears, your electronic boarding pass will be issued automatically.
                  </p>
                </div>

                {paymentError && (
                  <div
                    role="alert"
                    className="border border-[var(--status-cancelled)]/35 bg-[var(--status-cancelled-bg)]/50 px-4 py-3 text-xs text-[var(--status-cancelled)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="font-medium leading-relaxed">
                      {paymentError}
                    </span>
                    <button
                      type="button"
                      disabled={isInitializingPayment || isExpired}
                      onClick={handleInitializePayment}
                      className="text-xs font-bold underline underline-offset-4 hover:opacity-80 cursor-pointer disabled:opacity-50"
                    >
                      {isInitializingPayment ? "Preparing..." : "Try again"}
                    </button>
                  </div>
                )}

                {stripeConfigured && paymentData?.clientSecret ? (
                  <StripePaymentForm
                    clientSecret={paymentData.clientSecret}
                    paymentId={paymentData.payment._id}
                    amount={
                      paymentData.payment.amount ||
                      booking.priceBreakdown.totalPrice
                    }
                    currency={
                      paymentData.payment.currency ||
                      booking.priceBreakdown.currency ||
                      "USD"
                    }
                    disabled={isExpired || isSubmitting}
                    onPaymentSucceeded={handleStripePaymentSucceeded}
                    onRetryPayment={handleRetryPayment}
                  />
                ) : (
                  !paymentError && (
                    <div className="p-4 border border-[var(--rule)] bg-white text-xs text-[var(--muted)] leading-relaxed">
                      {!stripeConfigured
                        ? "Card checkout fields are unavailable until payment gateway keys are configured for this environment."
                        : "Preparing secure card checkout..."}
                    </div>
                  )
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--rule)]">
                  {(!stripeConfigured || !paymentData?.clientSecret) && (
                    <m.button
                      type="button"
                      disabled={isSubmitting || isExpired}
                      whileTap={
                        isSubmitting || isExpired ? undefined : { scale: 0.98 }
                      }
                      onClick={handleCheckStatus}
                      className="h-12 px-7 bg-[var(--ink)] text-white text-sm font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors inline-flex items-center gap-2 group cursor-pointer disabled:opacity-50"
                    >
                      <span>
                        {isSubmitting
                          ? "Checking status..."
                          : "Confirm & check status"}
                      </span>
                      {!isSubmitting && (
                        <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      )}
                    </m.button>
                  )}

                  {stripeConfigured && paymentData?.clientSecret && (
                    <button
                      type="button"
                      disabled={isSubmitting || isExpired}
                      onClick={handleCheckStatus}
                      className="h-11 px-5 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? "Refreshing..." : "Refresh reservation status"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setStep("PASSENGERS")}
                    className="h-11 px-6 border border-[var(--rule)] text-xs sm:text-sm font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 transition-colors cursor-pointer"
                  >
                    Edit passengers
                  </button>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-28">
          <CheckoutSummarySidebar
            booking={booking}
            extraBaggageKg={extraBaggageKg}
            onExtraBaggageChange={setExtraBaggageKg}
            acceptPolicies={acceptPolicies}
            onAcceptPoliciesChange={(checked) => {
              setAcceptPolicies(checked);
              if (checked) setPolicyError(undefined);
            }}
            onSubmit={handlePassengerSubmit}
            isSubmitting={isSubmitting}
            isExpired={isExpired}
            step={step}
            policyError={policyError}
          />
        </div>
      </div>
    </div>
  );
}
