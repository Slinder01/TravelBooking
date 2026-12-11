"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";
import { refreshSession } from "@/lib/session-refresh";
import { cn } from "@/lib/utils";

let lastSilentAttempt = 0;

const pageInset = "mx-auto w-full max-w-[1440px] px-4 sm:px-12 lg:px-[60px]";
const btnPrimary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--ink)] px-6 text-sm font-bold text-white transition-colors duration-300 hover:bg-[var(--ink-hover)]";

/**
 * Shown when the server rendered a page without a valid access token. The 15-minute access
 * cookie may simply have expired, so first try a silent refresh with the 7-day refresh token;
 * only ask the user to sign in when that fails.
 */
export function SignInPrompt({ returnTo, message, eyebrow = "Itineraries" }: { returnTo: string; message: string; eyebrow?: string }) {
  const router = useRouter();
  const { refresh: refreshUser } = useAuth();
  // One silent attempt per 20 s, so a refresh that doesn't fix the page can't loop.
  const [checking, setChecking] = useState(() => Date.now() - lastSilentAttempt > 20_000);

  useEffect(() => {
    if (!checking) return;
    lastSilentAttempt = Date.now();
    let active = true;
    refreshSession().then(async (renewed) => {
      if (!active) return;
      if (renewed) {
        await refreshUser();
        router.refresh();   // re-render the server component with the new cookie
      } else {
        setChecking(false);
      }
    });
    return () => {
      active = false;
    };
  }, [checking, router, refreshUser]);

  if (checking) {
    return (
      <section className={cn(pageInset, "py-20")} aria-busy="true">
        <p className="mb-4 text-sm text-[var(--muted)]">{eyebrow}</p>
        <div className="h-14 max-w-xl animate-pulse bg-[var(--panel-gray)]" />
        <p className="mt-6 text-sm text-[var(--muted)]">Restoring your session…</p>
      </section>
    );
  }

  return (
    <section className={cn(pageInset, "py-20")}>
      <p className="mb-4 text-sm text-[var(--muted)]">{eyebrow}</p>
      <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">{message}</h1>
      <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`} className={cn(btnPrimary, "mt-8")}>
        Sign in
      </Link>
    </section>
  );
}
