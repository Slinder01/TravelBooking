"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import { toast } from "sonner";
import { PassengerFormList } from "@/components/bookings/passenger-form-list";
import { SeatMapPicker } from "@/components/bookings/seat-map-picker";
import { CheckoutSummarySidebar } from "@/components/bookings/checkout-summary-sidebar";
import {
  CheckoutExpiredBanner,
  CheckoutPaymentStep,
  CheckoutTopBar,
} from "@/components/bookings/checkout-sections";
import {
  CheckoutStep,
  mergeBookingLegs,
  useCheckoutPaymentActions,
  useHoldCountdown,
} from "@/components/bookings/use-checkout-payment";
import {
  acceptFlightPolicies,
  createFlightPayment,
  submitFlightBooking,
  updateFlightBooking,
} from "@/lib/flight-bookings-api";
import { getLastFlightSearchHref } from "@/lib/flight-search-persistence";
import {
  FlightBookingRecord,
  PassengerInput,
  PassengerType,
} from "@/types/flights";

interface CheckoutClientProps {
  initialBooking: FlightBookingRecord;
}

interface PassengerFormItem extends PassengerInput {
  formKey: string;
}

function buildInitialPassengers(booking: FlightBookingRecord): PassengerFormItem[] {
  const adults = booking.adultCount ?? booking.passengerCount;
  const childrenCount = booking.childCount ?? 0;
  const infants = booking.infantCount ?? 0;
  const types: PassengerType[] = [
    ...Array.from({ length: adults }, () => "adult" as PassengerType),
    ...Array.from({ length: childrenCount }, () => "child" as PassengerType),
    ...Array.from({ length: infants }, () => "infant" as PassengerType),
  ];
  return types.map((expectedType, i) => ({
    formKey: `p-seat-${i + 1}-${booking._id.slice(-6)}`,
    firstName: booking.passengers?.[i]?.firstName || "",
    lastName: booking.passengers?.[i]?.lastName || "",
    passportNumber: booking.passengers?.[i]?.passportNumber || "",
    dateOfBirth: booking.passengers?.[i]?.dateOfBirth || "",
    nationality: booking.passengers?.[i]?.nationality || "",
    passengerType: booking.passengers?.[i]?.passengerType || expectedType,
    extraBagsCount: booking.passengers?.[i]?.extraBagsCount ?? 0,
    extraBaggageKg: booking.passengers?.[i]?.extraBaggageKg ?? 0,
    seatNumber: booking.passengers?.[i]?.seatNumber,
    returnSeatNumber: booking.passengers?.[i]?.returnSeatNumber,
  }));
}

function getAgeYearsOnDate(dobIso: string, refIso: string): number {
  const [dy, dm, dd] = dobIso.split("-").map(Number);
  const [ry, rm, rd] = refIso.split("-").map(Number);
  let age = ry - dy;
  if (rm < dm || (rm === dm && rd < dd)) age -= 1;
  return age;
}

function validatePassengers(
  passengers: PassengerFormItem[],
  booking: FlightBookingRecord
): Record<string, string> {
  const newErrors: Record<string, string> = {};
  const todayIso = new Date().toISOString().slice(0, 10);
  const flightObj =
    typeof booking.flightId === "object" && booking.flightId !== null
      ? booking.flightId
      : null;
  const departureIso =
    flightObj?.departureDateLocal ||
    (flightObj?.departureTimeUtc ? flightObj.departureTimeUtc.slice(0, 10) : todayIso);

  passengers.forEach((p, idx) => {
    if (!p.firstName.trim()) newErrors[`${idx}.firstName`] = "Enter first name as shown on passport";
    if (!p.lastName.trim()) newErrors[`${idx}.lastName`] = "Enter last name as shown on passport";
    if (!p.passportNumber.trim()) newErrors[`${idx}.passportNumber`] = "Enter a valid passport number";
    if (!p.dateOfBirth) {
      newErrors[`${idx}.dateOfBirth`] = "Select date of birth";
    } else if (p.dateOfBirth > todayIso) {
      newErrors[`${idx}.dateOfBirth`] = "Date of birth cannot be in the future";
    } else {
      const age = getAgeYearsOnDate(p.dateOfBirth, departureIso);
      const type = p.passengerType || "adult";
      if (type === "adult" && age < 12) {
        newErrors[`${idx}.dateOfBirth`] = "Adult traveler must be 12 or older on departure";
      } else if (type === "child" && (age < 2 || age > 11)) {
        newErrors[`${idx}.dateOfBirth`] = "Child traveler must be aged 2–11 on departure";
      } else if (type === "infant" && (age < 0 || age >= 2)) {
        newErrors[`${idx}.dateOfBirth`] = "Infant traveler must be under 2 on departure";
      }
    }
  });
  return newErrors;
}

export function CheckoutClient({ initialBooking }: CheckoutClientProps) {
  const router = useRouter();
  const lenis = useLenis();
  const [booking, setBooking] = useState<FlightBookingRecord>(initialBooking);
  const hasSubmittedPassengers =
    (initialBooking.passengers?.length ?? 0) > 0 &&
    Boolean(initialBooking.bookingReference);
  const [step, setStep] = useState<CheckoutStep>(
    initialBooking.status === "PENDING_PAYMENT" && hasSubmittedPassengers
      ? "PAYMENT"
      : "PASSENGERS"
  );
  const [passengers, setPassengers] = useState<PassengerFormItem[]>(() =>
    buildInitialPassengers(initialBooking)
  );
  const extraBaggageKg = passengers.reduce(
    (sum, p) => sum + (p.extraBaggageKg ?? 0),
    0
  );
  const extraBagsCount = passengers.reduce(
    (sum, p) => sum + (p.extraBagsCount ?? 0),
    0
  );
  const [acceptPolicies, setAcceptPolicies] = useState<boolean>(
    Boolean(
      initialBooking.acceptPolicies ||
        initialBooking.policySnapshot?.acceptedAt ||
        hasSubmittedPassengers
    )
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [policyError, setPolicyError] = useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { isExpired, isUrgent, holdProgress, timeFormatted } = useHoldCountdown(
    booking.status,
    booking.holdExpiresAt,
    step
  );

  const payment = useCheckoutPaymentActions({
    bookingId: booking._id,
    step,
    isExpired,
    setBooking,
    setIsSubmitting,
  });

  const scrollToFirstError = (firstErrorKey?: string) => {
    if (!firstErrorKey) return;
    const el = document.querySelector<HTMLElement>(`[data-field-key="${firstErrorKey}"]`);
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -120 });
    else el.scrollIntoView({ block: "center" });
    const focusable = el.matches("input, button")
      ? el
      : el.querySelector<HTMLElement>("input, button");
    focusable?.focus({ preventScroll: true });
  };

  const handlePassengerChange = (idx: number, updated: PassengerInput) => {
    setPassengers((prev) => prev.map((p, i) => (i === idx ? { ...p, ...updated } : p)));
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
    const newErrors = validatePassengers(passengers, booking);
    setErrors(newErrors);
    scrollToFirstError(Object.keys(newErrors)[0]);
    setPolicyError(
      acceptPolicies ? undefined : "Accept carrier terms and cancellation policies to continue"
    );
    if (Object.keys(newErrors).length > 0 || !acceptPolicies) {
      toast.error("Complete required passenger details", {
        description: "Review the highlighted fields before continuing to payment.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const usePerBag = booking.policySnapshot?.extraBagPrice != null;
      const isPendingUpdate = Boolean(
        booking.bookingReference && (booking.passengers?.length ?? 0) > 0
      );
      const passengerPayload: PassengerInput[] = passengers.map((p) => ({
        firstName: p.firstName,
        lastName: p.lastName,
        passportNumber: p.passportNumber,
        dateOfBirth: p.dateOfBirth,
        nationality: p.nationality,
        passengerType: p.passengerType,
        ...(p.passengerType === "infant"
          ? { extraBagsCount: 0, extraBaggageKg: 0 }
          : usePerBag
          ? { extraBagsCount: p.extraBagsCount ?? 0, extraBaggageKg: 0 }
          : { extraBagsCount: 0, extraBaggageKg: p.extraBaggageKg ?? 0 }),
      }));
      const updated = isPendingUpdate
        ? await updateFlightBooking(booking._id, {
            passengers: passengerPayload,
            acceptPolicies: true,
          })
        : await submitFlightBooking({
            holdId: booking._id,
            passengers: passengerPayload,
            acceptPolicies: true,
          });
      setBooking((prev) => mergeBookingLegs(prev, updated));
      setPassengers(buildInitialPassengers(updated));
      toast.success(isPendingUpdate ? "Booking details updated" : "Passenger details saved", {
        description: "Choose your preferred cabin seats or continue directly to payment.",
      });
      payment.setPaymentData(null);
      payment.setPaymentError(null);
      setStep("SEATS");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save booking details");
    } finally {
      setIsSubmitting(false);
    }
  };

  const proceedToPayment = async (latestBooking?: FlightBookingRecord) => {
    const targetBooking = latestBooking ?? booking;
    if (latestBooking) {
      setBooking((prev) => mergeBookingLegs(prev, latestBooking));
      setPassengers(buildInitialPassengers(latestBooking));
    }
    payment.markAutoInitAttempted();
    payment.setPaymentError(null);
    setStep("PAYMENT");
    await preparePaymentAfterSave(targetBooking._id);
  };

  const preparePaymentAfterSave = async (savedBookingId: string) => {
    try {
      await acceptFlightPolicies(savedBookingId);
      if (payment.stripeConfigured) {
        payment.setPaymentData(await createFlightPayment(savedBookingId));
      }
    } catch (payErr: unknown) {
      payment.setPaymentError(
        payErr instanceof Error ? payErr.message : "Unable to prepare card payment right now"
      );
    }
  };

  const hasUnsavedPassengerEdits = (() => {
    const saved = booking.passengers ?? [];
    if (saved.length !== passengers.length) return true;
    return passengers.some((p, idx) => {
      const s = saved[idx];
      if (!s) return true;
      return (
        p.firstName.trim() !== (s.firstName ?? "").trim() ||
        p.lastName.trim() !== (s.lastName ?? "").trim() ||
        p.passportNumber.trim() !== (s.passportNumber ?? "").trim() ||
        (p.dateOfBirth ?? "") !== (s.dateOfBirth ?? "") ||
        (p.nationality ?? "") !== (s.nationality ?? "") ||
        (p.extraBagsCount ?? 0) !== (s.extraBagsCount ?? 0) ||
        (p.extraBaggageKg ?? 0) !== (s.extraBaggageKg ?? 0)
      );
    });
  })();

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] pt-8 pb-20 space-y-8">
      <CheckoutTopBar
        step={step}
        canSelectSeats={Boolean((booking.passengers?.length ?? 0) > 0 && booking.bookingReference)}
        onSelectPassengersStep={() => step !== "PASSENGERS" && setStep("PASSENGERS")}
        onSelectSeatsStep={() => {
          if ((booking.passengers?.length ?? 0) > 0 && booking.bookingReference) {
            if (step === "PASSENGERS" && hasUnsavedPassengerEdits) {
              void handlePassengerSubmit();
            } else {
              setStep("SEATS");
            }
          }
        }}
        onBackToFlights={() =>
          router.push(getLastFlightSearchHref(), { transitionTypes: ["nav-back"] })
        }
        isExpired={isExpired}
        isUrgent={isUrgent}
        timeFormatted={timeFormatted}
        holdProgress={holdProgress}
      />

      <CheckoutExpiredBanner
        isExpired={isExpired}
        onSearchFlights={() => router.push(getLastFlightSearchHref())}
      />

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
                  policySnapshot={booking.policySnapshot}
                  onChange={handlePassengerChange}
                  errors={errors}
                  disabled={isExpired || isSubmitting}
                />
              </m.div>
            ) : step === "SEATS" ? (
              <m.div
                key="step-seats"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <SeatMapPicker
                  booking={booking}
                  mode="checkout"
                  disabled={isExpired || isSubmitting}
                  onBack={() => setStep("PASSENGERS")}
                  onSkip={() => void proceedToPayment()}
                  onSaved={(updated) => proceedToPayment(updated)}
                />
              </m.div>
            ) : (
              <CheckoutPaymentStep
                key="step-payment"
                booking={booking}
                paymentData={payment.paymentData}
                paymentError={payment.paymentError}
                stripeConfigured={payment.stripeConfigured}
                isExpired={isExpired}
                isSubmitting={isSubmitting}
                isInitializingPayment={payment.isInitializingPayment}
                onInitializePayment={payment.handleInitializePayment}
                onPaymentSucceeded={payment.handleStripePaymentSucceeded}
                onRetryPayment={payment.handleRetryPayment}
                onCheckStatus={payment.handleCheckStatus}
                onEditSeats={() => setStep("SEATS")}
                onEditPassengers={() => setStep("PASSENGERS")}
              />
            )}
          </AnimatePresence>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-28">
          <CheckoutSummarySidebar
            booking={booking}
            passengers={passengers}
            extraBaggageKg={extraBaggageKg}
            extraBagsCount={extraBagsCount}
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
