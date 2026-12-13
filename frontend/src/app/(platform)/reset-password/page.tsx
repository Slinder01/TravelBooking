"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  DangerCircleIcon,
} from "@/components/ui/icons";
import { PageTransition } from "@/components/ui/page-transition";
import { PasswordField } from "@/components/ui/password-field";

type ResetPasswordResponse = {
  message?: string | string[];
};

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const { refresh } = useAuth();
  const token = (searchParams.get("token") || "").trim();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const passwordValid =
    newPassword.length >= 8 && PASSWORD_PATTERN.test(newPassword);
  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!passwordValid) {
      setError(
        "Password must be at least 8 characters and include a letter and a number."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Please re-enter your new password.");
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ token, newPassword }),
      });

      const payload = (await response
        .json()
        .catch(() => ({}))) as ResetPasswordResponse;
      const messageText = Array.isArray(payload.message)
        ? payload.message.join(". ")
        : payload.message;

      if (!response.ok) {
        setError(messageText || "Reset link is invalid or has expired.");
        return;
      }

      await refresh();
      setDone(true);
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated", {
        description: "Sign in with your new password.",
      });
    } catch {
      setError("We could not update your password right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition>
      <main className="flex-1 w-full bg-white px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24 flex items-center justify-center">
        <section className="w-full max-w-lg border border-[var(--rule)] bg-white rounded-none rounded-br-[30px] p-8 sm:p-11 shadow-[0_12px_36px_rgba(32,33,33,0.05)]">
          {!token && (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-full bg-[var(--status-alert-bg)] flex items-center justify-center text-[var(--status-alert)]">
                <DangerCircleIcon className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Reset link unavailable.
                </h1>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  This password reset link is missing a valid token. Request a
                  new reset email to choose a new password.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  href="/forgot-password"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-6 text-sm font-bold text-white transition-colors"
                >
                  <span>Request a new link</span>
                  <ArrowUpRightIcon className="w-4 h-4 text-white" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] px-6 text-sm font-semibold text-[var(--ink)] transition-colors"
                >
                  <span>Back to sign in</span>
                </Link>
              </div>
            </div>
          )}

          {token && done && (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-full bg-[var(--status-confirmed-bg)] flex items-center justify-center text-[var(--status-confirmed)]">
                <CheckIcon className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Password updated.
                </h1>
                <p
                  role="status"
                  className="text-sm text-[var(--muted)] leading-relaxed"
                >
                  Your password has been reset successfully. Sign in with your
                  new password to continue.
                </p>
              </div>
              <div className="pt-2">
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-6 text-sm font-bold text-white transition-colors"
                >
                  <span>Sign in</span>
                  <ArrowUpRightIcon className="w-4 h-4 text-white" />
                </Link>
              </div>
            </div>
          )}

          {token && !done && (
            <div>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors mb-7"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5" />
                <span>Back to sign in</span>
              </Link>

              <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Choose a new password.
              </h1>
              <p className="text-sm text-[var(--muted)] mt-1.5 mb-7 leading-relaxed">
                Enter a new password for your Voya account. All existing
                sessions will be signed out for your security.
              </p>

              <form onSubmit={handleSubmit} className="space-y-5">
                <PasswordField
                  label="New password"
                  value={newPassword}
                  onChange={setNewPassword}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Create a new password"
                  showChecklist
                />

                <PasswordField
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Re-enter your new password"
                  hint={
                    passwordsMismatch
                      ? "Passwords do not match yet."
                      : undefined
                  }
                />

                {error && (
                  <div
                    role="alert"
                    className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)] space-y-2"
                  >
                    <p>{error}</p>
                    <Link
                      href="/forgot-password"
                      className="inline-block text-xs font-semibold underline underline-offset-4 hover:opacity-80"
                    >
                      Request a new reset link
                    </Link>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || !passwordValid || newPassword !== confirmPassword}
                  className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white px-7 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed group"
                >
                  <span>{busy ? "Updating…" : "Update password"}</span>
                  <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </form>
            </div>
          )}
        </section>
      </main>
    </PageTransition>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full bg-white px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24 flex items-center justify-center">
          <div className="w-full max-w-lg h-80 bg-[var(--panel-gray)] animate-pulse rounded-none rounded-br-[30px]" />
        </main>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
