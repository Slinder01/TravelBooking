"use client";

import { AnimatePresence, m } from "motion/react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import { StripePaymentForm } from "@/components/bookings/stripe-payment-form";
import { useCurrency } from "@/components/providers/currency-provider";
import { FlightBookingRecord, PaymentInitResponse } from "@/types/flights";
import { cn, formatCurrency } from "@/lib/utils";

export function CheckoutTopBar({
  step,
  canSelectSeats,
  onSelectPassengersStep,
  onSelectSeatsStep,
  onBackToFlights,
  isExpired,
  isUrgent,
  timeFormatted,
  holdProgress,
}: {
  step: "PASSENGERS" | "SEATS" | "PAYMENT";
  canSelectSeats: boolean;
  onSelectPassengersStep: () => void;
  onSelectSeatsStep: () => void;
  onBackToFlights: () => void;
  isExpired: boolean;
  isUrgent: boolean;
  timeFormatted: string;
  holdProgress: number;
}) {
  const isPassengersDone = step === "SEATS" || step === "PAYMENT";
  const isSeatsDone = step === "PAYMENT";

  return (
    <div className="relative pb-5 border-b border-[var(--rule)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToFlights}
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer group"
        >
          <span className="w-9 h-9 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] group-hover:bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)] transition-colors">
            <ArrowLeftIcon className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
          </span>
          <span>Back to flights</span>
        </button>

        <nav
          aria-label="Checkout progress"
          className="flex flex-wrap items-center gap-4 sm:gap-6 order-3 sm:order-2 w-full sm:w-auto pt-2 sm:pt-0"
        >
          <button
            type="button"
            onClick={onSelectPassengersStep}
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
                isPassengersDone
                  ? "bg-[var(--status-confirmed)] text-white"
                  : "bg-[var(--ink)] text-white"
              )}
            >
              {isPassengersDone ? <CheckIcon className="w-3 h-3" /> : "1"}
            </span>
            <span>Passengers</span>
            {step === "PASSENGERS" && (
              <m.span
                layoutId="checkoutActiveStep"
                transition={{ type: "spring", stiffness: 460, damping: 36 }}
                className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--ink)]"
              />
            )}
          </button>

          <span className="w-4 h-px bg-[var(--rule)] hidden sm:block" aria-hidden="true" />

          <button
            type="button"
            disabled={!canSelectSeats}
            onClick={onSelectSeatsStep}
            className={cn(
              "relative pb-2 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors",
              step === "SEATS"
                ? "text-[var(--ink)]"
                : isSeatsDone
                ? "text-[var(--status-confirmed)] hover:text-[var(--ink)] cursor-pointer"
                : "text-[var(--muted)] disabled:cursor-default"
            )}
          >
            <span
              className={cn(
                "w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums transition-colors",
                step === "SEATS"
                  ? "bg-[var(--ink)] text-white"
                  : isSeatsDone
                  ? "bg-[var(--status-confirmed)] text-white"
                  : "bg-[var(--panel-gray)] text-[var(--muted)] border border-[var(--rule)]"
              )}
            >
              {isSeatsDone ? <CheckIcon className="w-3 h-3" /> : "2"}
            </span>
            <span>Seats (optional)</span>
            {step === "SEATS" && (
              <m.span
                layoutId="checkoutActiveStep"
                transition={{ type: "spring", stiffness: 460, damping: 36 }}
                className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--ink)]"
              />
            )}
          </button>

          <span className="w-4 h-px bg-[var(--rule)] hidden sm:block" aria-hidden="true" />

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
              3
            </span>
            <span>Payment</span>
            {step === "PAYMENT" && (
              <m.span
                layoutId="checkoutActiveStep"
                transition={{ type: "spring", stiffness: 460, damping: 36 }}
                className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--ink)]"
              />
            )}
          </div>
        </nav>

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
  );
}

export function CheckoutExpiredBanner({
  isExpired,
  onSearchFlights,
}: {
  isExpired: boolean;
  onSearchFlights: () => void;
}) {
  return (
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
              Held inventory is released after 10 minutes so seats remain available to other travelers.
            </p>
          </div>
          <button
            type="button"
            onClick={onSearchFlights}
            className="h-11 px-6 bg-[var(--ink)] text-white text-xs font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors cursor-pointer flex-shrink-0"
          >
            Search flights
          </button>
        </m.div>
      )}
    </AnimatePresence>
  );
}

function PaymentAmountBox({ totalPrice }: { totalPrice: number }) {
  const { currency, formatPrice } = useCurrency();
  return (
    <div className="p-5 bg-[var(--panel-gray)]/55 border border-[var(--rule)] space-y-2">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold text-[var(--muted)]">Amount due</span>
        <div className="text-right">
          <span className="text-2xl font-bold text-[var(--ink)] tracking-[-0.02em] block">
            {formatPrice(totalPrice)}
          </span>
          {currency !== "EGP" && (
            <span className="text-[11px] text-[var(--muted)]">
              Billed in {formatCurrency(totalPrice, "EGP")}
            </span>
          )}
        </div>
      </div>
      <p className="text-xs text-[var(--muted)] leading-relaxed">
        Your passenger details and fare terms are locked under your active hold. Once payment clears, your electronic boarding pass will be issued automatically.
      </p>
    </div>
  );
}

function PaymentStepFooter({
  hasStripeClientSecret,
  isSubmitting,
  isExpired,
  onCheckStatus,
  onEditSeats,
  onEditPassengers,
}: {
  hasStripeClientSecret: boolean;
  isSubmitting: boolean;
  isExpired: boolean;
  onCheckStatus: () => void;
  onEditSeats: () => void;
  onEditPassengers: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--rule)]">
      {!hasStripeClientSecret ? (
        <m.button
          type="button"
          disabled={isSubmitting || isExpired}
          whileTap={isSubmitting || isExpired ? undefined : { scale: 0.98 }}
          onClick={onCheckStatus}
          className="h-12 px-7 bg-[var(--ink)] text-white text-sm font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors inline-flex items-center gap-2 group cursor-pointer disabled:opacity-50"
        >
          <span>{isSubmitting ? "Checking status..." : "Confirm & check status"}</span>
          {!isSubmitting && (
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          )}
        </m.button>
      ) : (
        <button
          type="button"
          disabled={isSubmitting || isExpired}
          onClick={onCheckStatus}
          className="h-11 px-5 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 transition-colors cursor-pointer disabled:opacity-50"
        >
          {isSubmitting ? "Refreshing..." : "Refresh reservation status"}
        </button>
      )}

      <button
        type="button"
        onClick={onEditSeats}
        className="h-11 px-5 border border-[var(--rule)] text-xs sm:text-sm font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 transition-colors cursor-pointer"
      >
        Select / change seats
      </button>

      <button
        type="button"
        onClick={onEditPassengers}
        className="h-11 px-6 border border-[var(--rule)] text-xs sm:text-sm font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 transition-colors cursor-pointer"
      >
        Edit passengers
      </button>
    </div>
  );
}

export function CheckoutPaymentStep({
  booking,
  paymentData,
  paymentError,
  stripeConfigured,
  isExpired,
  isSubmitting,
  isInitializingPayment,
  onInitializePayment,
  onPaymentSucceeded,
  onRetryPayment,
  onCheckStatus,
  onEditSeats,
  onEditPassengers,
}: {
  booking: FlightBookingRecord;
  paymentData: PaymentInitResponse | null;
  paymentError: string | null;
  stripeConfigured: boolean;
  isExpired: boolean;
  isSubmitting: boolean;
  isInitializingPayment: boolean;
  onInitializePayment: () => void;
  onPaymentSucceeded: (paymentId: string) => Promise<void>;
  onRetryPayment: () => Promise<void>;
  onCheckStatus: () => void;
  onEditSeats: () => void;
  onEditPassengers: () => void;
}) {
  const hasStripeClientSecret = stripeConfigured && Boolean(paymentData?.clientSecret);

  return (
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

      <PaymentAmountBox totalPrice={booking.priceBreakdown.totalPrice} />

      {paymentError && (
        <div
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-xs text-[var(--status-alert)] flex flex-wrap items-center justify-between gap-3"
        >
          <span className="font-medium leading-relaxed">{paymentError}</span>
          <button
            type="button"
            disabled={isInitializingPayment || isExpired}
            onClick={onInitializePayment}
            className="text-xs font-bold underline underline-offset-4 hover:opacity-80 cursor-pointer disabled:opacity-50"
          >
            {isInitializingPayment ? "Preparing..." : "Try again"}
          </button>
        </div>
      )}

      {hasStripeClientSecret && paymentData ? (
        <StripePaymentForm
          clientSecret={paymentData.clientSecret!}
          paymentId={paymentData.payment._id}
          amount={paymentData.payment.amount || booking.priceBreakdown.totalPrice}
          currency={paymentData.payment.currency || booking.priceBreakdown.currency || "EGP"}
          disabled={isExpired || isSubmitting}
          onPaymentSucceeded={onPaymentSucceeded}
          onRetryPayment={onRetryPayment}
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

      <PaymentStepFooter
        hasStripeClientSecret={hasStripeClientSecret}
        isSubmitting={isSubmitting}
        isExpired={isExpired}
        onCheckStatus={onCheckStatus}
        onEditSeats={onEditSeats}
        onEditPassengers={onEditPassengers}
      />
    </m.div>
  );
}
