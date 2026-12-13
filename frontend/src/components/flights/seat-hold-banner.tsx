"use client";

import { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { m, AnimatePresence } from "motion/react";
import { ClockIcon, ArrowRightIcon, CloseIcon } from "@/components/ui/icons";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { FlightHoldSession } from "@/types/flights";
import { useCurrency } from "@/components/providers/currency-provider";

interface SeatHoldBannerProps {
  holdSession: FlightHoldSession | null;
  onExpire?: () => void;
  onDismiss?: () => void;
  onProceed?: () => void;
}

function getInitialSecondsLeft(expiresAt?: string, maxDuration = 600): number {
  if (!expiresAt) return maxDuration;
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return diff > 0 ? Math.min(maxDuration, diff) : 0;
}

function SeatHoldBannerInner({
  holdSession,
  onExpire,
  onDismiss,
  onProceed,
}: {
  holdSession: FlightHoldSession;
  onExpire?: () => void;
  onDismiss?: () => void;
  onProceed?: () => void;
}) {
  const { formatPrice } = useCurrency();
  const totalDuration = holdSession.holdDurationSeconds || 600;
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    getInitialSecondsLeft(holdSession.expiresAt, totalDuration)
  );
  const isExpired = secondsLeft <= 0;

  const handleExpire = useEffectEvent(() => {
    onExpire?.();
  });

  useEffect(() => {
    if (isExpired) {
      handleExpire();
      return;
    }

    const syncFromClock = () => {
      const next = getInitialSecondsLeft(holdSession.expiresAt, totalDuration);
      setSecondsLeft(next);
    };

    const interval = setInterval(syncFromClock, 1000);
    document.addEventListener("visibilitychange", syncFromClock);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", syncFromClock);
    };
  }, [isExpired, holdSession.expiresAt, totalDuration]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const isExpiringSoon = secondsLeft < 120;
  const progressPercent = Math.max(0, Math.min(100, (secondsLeft / totalDuration) * 100));

  const hasReturn = Boolean(holdSession.returnFlightNumber);

  return (
    <m.div
      initial={{ y: 36, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 36, opacity: 0 }}
      transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
      className="fixed bottom-0 left-0 right-0 z-50 md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:max-w-3xl md:px-4 w-full tabular-nums"
    >
      <div className="bg-[var(--midnight)] text-white rounded-none md:rounded-br-[25px] p-4 sm:p-5 border-t md:border border-white/15 relative overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-5">
        {/* Progress Bar Line */}
        <div className="absolute top-0 left-0 h-1 bg-white/10 w-full">
          <div
            className={`h-full transition-all duration-1000 ${
              isExpiringSoon ? "bg-[var(--status-alert)]" : "bg-[var(--terracotta)]"
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-1">
          {/* Left: Timer pill, airline logo & Flight detail */}
          <div className="flex items-center gap-3">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs sm:text-sm font-bold border flex-shrink-0 ${
                isExpiringSoon
                  ? "bg-[var(--status-alert-bg)] text-[var(--status-alert)] border-[var(--status-alert)]"
                  : "bg-[var(--status-hold-bg)] text-[var(--status-hold)] border-[var(--status-hold)]"
              }`}
            >
              <ClockIcon className="w-3.5 h-3.5" />
              <span>
                {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
              </span>
            </div>

            <div className="w-7 h-7 sm:w-8 sm:h-8 flex-shrink-0">
              <AirlineLogo
                airlineName={holdSession.airlineName}
                iataCode={holdSession.flightNumber.replace(/[^A-Za-z]/g, "").slice(0, 2)}
                logoUrl={holdSession.airlineLogoUrl}
                className="w-full h-full"
              />
            </div>

            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5 truncate">
                <span>{hasReturn ? `${holdSession.flightNumber} + ${holdSession.returnFlightNumber}` : holdSession.flightNumber}</span>
                <span className="text-white/40">/</span>
                <span>
                  {holdSession.departureAirportIata} {hasReturn ? "⇄" : "→"} {holdSession.arrivalAirportIata}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-white/70 truncate">
                {holdSession.passengerCount} {holdSession.passengerCount === 1 ? "seat" : "seats"}
                {holdSession.infantCount ? ` + ${holdSession.infantCount} infant` : ""} · {holdSession.cabinClass} ({formatPrice(holdSession.totalHoldPrice)})
              </p>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center justify-end gap-2.5 sm:gap-3">
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Release hold"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/20 hover:bg-white/10 text-white/75 hover:text-white transition-colors flex items-center justify-center cursor-pointer flex-shrink-0"
                title="Release hold"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}

            <Link
              href={`/flights/checkout/${holdSession.holdId}`}
              transitionTypes={["nav-forward"]}
              onClick={onProceed}
              className="h-10 sm:h-12 px-4 sm:px-6 rounded-full bg-[var(--terracotta)] hover:bg-[#a6624a] text-white text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer flex-shrink-0"
            >
              <span>Continue to Checkout</span>
              <ArrowRightIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
          </div>
        </div>
      </div>
    </m.div>
  );
}

export function SeatHoldBanner({
  holdSession,
  onExpire,
  onDismiss,
  onProceed,
}: SeatHoldBannerProps) {
  return (
    <AnimatePresence>
      {holdSession && (
        <SeatHoldBannerInner
          key={holdSession.holdId}
          holdSession={holdSession}
          onExpire={onExpire}
          onDismiss={onDismiss}
          onProceed={onProceed}
        />
      )}
    </AnimatePresence>
  );
}
