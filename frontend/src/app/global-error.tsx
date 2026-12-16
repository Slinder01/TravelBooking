"use client";

import { useEffect } from "react";
import { Hanken_Grotesk } from "next/font/google";
import "./globals.css";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import { DangerTriangleIcon, RestartIcon } from "@/components/ui/icons";

const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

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

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Voya global error boundary caught:", error);
  }, [error]);

  return (
    <html lang="en" className={`${hankenGrotesk.variable} h-full antialiased`}>
      <head>
        <title>Something Went Wrong — Voya</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body className="min-h-full flex flex-col bg-white text-[var(--ink)]">
        <header className="w-full border-b border-[var(--rule)] bg-white">
          <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] h-20 flex items-center justify-between">
            {/* Plain anchor ensures recovery works even if Next Router context failed */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="inline-flex items-center">
              <VoyaWordmark size="header" className="text-[var(--ink)] block" />
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-6 sm:px-12 py-16 sm:py-24">
          <section className="w-full max-w-2xl rounded-none rounded-br-[28px] border border-[var(--rule)] bg-white p-8 sm:p-12 space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--status-alert)]/30 bg-[var(--status-alert-bg)] text-[var(--status-alert)] text-xs font-semibold">
                <DangerTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Service Interruption</span>
              </div>

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.08] text-[var(--ink)]">
                  Something went wrong on our end.
                </h1>
                <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed">
                  Voya ran into an unexpected problem rendering the application. Your reservations and account remain unaffected — try reloading or returning to the home page.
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
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[var(--ink)] text-white text-sm font-semibold hover:bg-[var(--ink-hover)] transition-colors cursor-pointer active:scale-[0.97]"
              >
                <RestartIcon className="w-4 h-4" />
                <span>Try Again</span>
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/"
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] text-sm font-semibold hover:border-[var(--ink)] transition-colors active:scale-[0.97]"
              >
                <span>Back to Home</span>
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
