"use client";

import { useEffect } from "react";
import Link from "next/link";
import { m } from "motion/react";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import { KINETIC_EASE, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import {
  AirplaneIcon,
  ArrowUpRightIcon,
  BuildingsIcon,
  CompassIcon,
  DangerTriangleIcon,
  NotebookIcon,
  RestartIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface ErrorBoundaryViewProps {
  error: unknown;
  retry: () => void;
  withChrome?: boolean;
}

const RECOVERY_DESTINATIONS = [
  { href: "/flights", label: "Flights", detail: "Direct routes & live fares", icon: AirplaneIcon },
  { href: "/hotels", label: "Hotels", detail: "Curated stays worldwide", icon: BuildingsIcon },
  { href: "/itineraries", label: "Itineraries", detail: "Day-by-day trip plans", icon: CompassIcon },
  { href: "/journal", label: "Journal", detail: "Stories from travelers", icon: NotebookIcon },
] as const;

function getErrorDigest(error: unknown): string | null {
  if (
    error instanceof Error &&
    "digest" in error &&
    typeof (error as Error & { digest?: unknown }).digest === "string"
  ) {
    return (error as Error & { digest: string }).digest;
  }
  return null;
}

export function ErrorBoundaryView({
  error,
  retry,
  withChrome = false,
}: ErrorBoundaryViewProps) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Voya route error boundary caught:", error);
  }, [error]);

  return (
    <div className={cn("w-full min-w-0 bg-white flex flex-col", withChrome ? "min-h-screen" : "flex-1")}>
      {withChrome && (
        <header className="w-full border-b border-[var(--rule)] bg-white">
          <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] h-20 flex items-center justify-between">
            <Link href="/" className="inline-flex items-center">
              <VoyaWordmark size="header" className="text-[var(--ink)] block" />
            </Link>
            <nav aria-label="Primary recovery links" className="hidden sm:flex items-center gap-6 text-sm font-medium text-[var(--muted)]">
              <Link href="/flights" className="hover:text-[var(--ink)] transition-colors">
                Flights
              </Link>
              <Link href="/hotels" className="hover:text-[var(--ink)] transition-colors">
                Hotels
              </Link>
              <Link href="/itineraries" className="hover:text-[var(--ink)] transition-colors">
                Itineraries
              </Link>
              <Link href="/journal" className="hover:text-[var(--ink)] transition-colors">
                Journal
              </Link>
            </nav>
          </div>
        </header>
      )}

      <main className="flex-1 flex items-center justify-center px-6 sm:px-12 lg:px-[60px] py-16 sm:py-24">
        <m.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: KINETIC_EASE }}
          className="w-full max-w-3xl rounded-none rounded-br-[28px] border border-[var(--rule)] bg-white p-8 sm:p-12 space-y-8"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--status-alert)]/30 bg-[var(--status-alert-bg)] text-[var(--status-alert)] text-xs font-semibold">
              <DangerTriangleIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Temporary Interruption</span>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.08] text-[var(--ink)]">
                We couldn&apos;t load this page.
              </h1>
              <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed max-w-xl">
                Something unexpected happened while preparing your view. Your bookings and saved trips remain safe — try refreshing this section or head back to Voya.
              </p>
            </div>

            {digest && (
              <p className="text-xs text-[var(--muted)] tabular-nums">
                Reference: <span className="font-semibold text-[var(--ink)]">{digest}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className={cn(
                "inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[var(--ink)] text-white text-sm font-semibold hover:bg-[var(--ink-hover)] cursor-pointer",
                TACTILE_BUTTON
              )}
            >
              <RestartIcon className="w-4 h-4" />
              <span>Try Again</span>
            </button>
            <Link
              href="/"
              className={cn(
                "inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] text-sm font-semibold hover:border-[var(--ink)]",
                TACTILE_BUTTON
              )}
            >
              <span>Return Home</span>
            </Link>
          </div>

          <div className="pt-6 border-t border-[var(--rule)] space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              Continue Exploring
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {RECOVERY_DESTINATIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group p-3.5 border border-[var(--rule)] hover:border-[var(--ink)] bg-white transition-colors flex flex-col justify-between gap-2",
                      TACTILE_BUTTON
                    )}
                  >
                    <div className="flex items-center justify-between text-[var(--ink)]">
                      <Icon className="w-4 h-4" />
                      <ArrowUpRightIcon className="w-3.5 h-3.5 text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[var(--ink)]">{item.label}</div>
                      <div className="text-xs text-[var(--muted)]">{item.detail}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </m.section>
      </main>
    </div>
  );
}
