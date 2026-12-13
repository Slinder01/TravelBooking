"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import {
  ArrowUpRightIcon,
  CheckIcon,
  DangerCircleIcon,
  MailIcon,
} from "@/components/ui/icons";
import { PageTransition } from "@/components/ui/page-transition";

interface VerifyResult {
  ok: boolean;
  message: string;
}

// Deduplicate token verification calls across React 19 StrictMode double-effects
const verifyTokenRequests = new Map<string, Promise<VerifyResult>>();

function verifyEmailTokenOnce(token: string): Promise<VerifyResult> {
  const existing = verifyTokenRequests.get(token);
  if (existing) {
    return existing;
  }

  const request = fetch(
    `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
    {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    }
  )
    .then(async (response) => {
      const payload = (await response.json().catch(() => ({}))) as {
        verified?: boolean;
        message?: string | string[];
      };
      const messageText = Array.isArray(payload.message)
        ? payload.message.join(". ")
        : payload.message;

      if (!response.ok || payload.verified === false) {
        return {
          ok: false,
          message:
            messageText ||
            "This verification link is invalid or has expired.",
        };
      }

      return {
        ok: true,
        message: messageText || "Your email address has been verified.",
      };
    })
    .catch(() => ({
      ok: false,
      message: "We could not complete email verification. Please try again.",
    }));

  verifyTokenRequests.set(token, request);
  return request;
}

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { user, refresh } = useAuth();
  const rawToken = (searchParams.get("token") || "").trim();

  const [resolved, setResolved] = useState<{
    token: string;
    result: VerifyResult;
  } | null>(null);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!rawToken) {
      return;
    }

    let active = true;

    verifyEmailTokenOnce(rawToken).then(async (result) => {
      if (!active) return;
      setResolved({ token: rawToken, result });
      if (result.ok) {
        await refresh();
      }
    });

    return () => {
      active = false;
    };
  }, [rawToken, refresh]);

  const state:
    | { status: "verifying" }
    | { status: "verified"; message: string }
    | { status: "error"; message: string } = !rawToken
    ? {
        status: "error",
        message: "Verification token is missing from this link.",
      }
    : resolved && resolved.token === rawToken
      ? resolved.result.ok
        ? { status: "verified", message: resolved.result.message }
        : { status: "error", message: resolved.result.message }
      : { status: "verifying" };

  async function handleResend() {
    setResending(true);
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const payload = (await response.json().catch(() => ({}))) as {
        message?: string | string[];
      };
      const messageText = Array.isArray(payload.message)
        ? payload.message.join(". ")
        : payload.message;

      if (response.status === 429) {
        toast.info(
          messageText || "Please wait a moment before requesting another link."
        );
        return;
      }
      if (!response.ok) {
        toast.error(
          messageText || "Could not send a new verification link right now."
        );
        return;
      }

      toast.success("Verification link sent", {
        description:
          messageText || "Check your inbox for a fresh verification link.",
      });
    } catch {
      toast.error("Could not send a new verification link right now.");
    } finally {
      setResending(false);
    }
  }

  return (
    <PageTransition>
      <main className="flex-1 w-full bg-white px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24 flex items-center justify-center">
        <section className="w-full max-w-lg border border-[var(--rule)] bg-white rounded-none rounded-br-[30px] p-8 sm:p-11 shadow-[0_12px_36px_rgba(32,33,33,0.05)]">
          {state.status === "verifying" && (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)]">
                <MailIcon className="w-6 h-6" />
              </div>
              <h1 className="text-3xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                Verifying your email.
              </h1>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                Hold on while we confirm your verification link.
              </p>
            </div>
          )}

          {state.status === "verified" && (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-full bg-[var(--status-confirmed-bg)] flex items-center justify-center text-[var(--status-confirmed)]">
                <CheckIcon className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Email verified.
                </h1>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  {state.message} You can now reserve flights, book hotels, and
                  manage your trips without restriction.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  href={user ? "/flights" : "/login"}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-6 text-sm font-bold text-white transition-colors"
                >
                  <span>{user ? "Explore flights" : "Sign in"}</span>
                  <ArrowUpRightIcon className="w-4 h-4 text-white" />
                </Link>
                {user && (
                  <Link
                    href="/account"
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] px-6 text-sm font-semibold text-[var(--ink)] transition-colors"
                  >
                    <span>Go to account</span>
                  </Link>
                )}
              </div>
            </div>
          )}

          {state.status === "error" && (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-full bg-[var(--status-alert-bg)] flex items-center justify-center text-[var(--status-alert)]">
                <DangerCircleIcon className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Verification link unavailable.
                </h1>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  {state.message}
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                {user && user.emailVerified === false ? (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-6 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <span>
                      {resending ? "Sending…" : "Resend verification link"}
                    </span>
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-6 text-sm font-bold text-white transition-colors"
                  >
                    <span>Sign in to request a new link</span>
                    <ArrowUpRightIcon className="w-4 h-4 text-white" />
                  </Link>
                )}
                <Link
                  href="/"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] px-6 text-sm font-semibold text-[var(--ink)] transition-colors"
                >
                  <span>Back to home</span>
                </Link>
              </div>
            </div>
          )}
        </section>
      </main>
    </PageTransition>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full bg-white px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24 flex items-center justify-center">
          <div className="w-full max-w-lg h-64 bg-[var(--panel-gray)] animate-pulse rounded-none rounded-br-[30px]" />
        </main>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
