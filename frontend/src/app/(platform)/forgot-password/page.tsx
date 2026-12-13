"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  MailIcon,
} from "@/components/ui/icons";
import { PageTransition } from "@/components/ui/page-transition";

type ForgotPasswordResponse = {
  message?: string | string[];
};

const DEFAULT_SUCCESS_MESSAGE =
  "If an account exists for that email, a password reset link has been sent.";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ email: trimmedEmail }),
      });

      const payload = (await response
        .json()
        .catch(() => ({}))) as ForgotPasswordResponse;
      const messageText = Array.isArray(payload.message)
        ? payload.message.join(". ")
        : payload.message;

      if (!response.ok) {
        setError(
          messageText || "Please enter a valid email address and try again."
        );
        return;
      }

      const confirmation = messageText || DEFAULT_SUCCESS_MESSAGE;
      setSubmittedMessage(confirmation);
      toast.success("Check your inbox", {
        description: confirmation,
      });
    } catch {
      setError("We could not send your request right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition>
      <main className="flex-1 w-full bg-white px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24 flex items-center justify-center">
        <section className="w-full max-w-lg border border-[var(--rule)] bg-white rounded-none rounded-br-[30px] p-8 sm:p-11 shadow-[0_12px_36px_rgba(32,33,33,0.05)]">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors mb-7"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>Back to sign in</span>
          </Link>

          {submittedMessage ? (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] flex items-center justify-center text-[var(--ink)]">
                <MailIcon className="w-6 h-6" />
              </div>

              <div className="space-y-2">
                <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Check your inbox.
                </h1>
                <p
                  role="status"
                  className="text-sm text-[var(--muted)] leading-relaxed"
                >
                  {submittedMessage}
                </p>
                <p className="text-xs text-[var(--muted)] leading-relaxed pt-1">
                  Reset links remain valid for 30 minutes. Check your spam
                  folder if the message does not arrive shortly.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-6 text-sm font-bold text-white transition-colors"
                >
                  <span>Back to sign in</span>
                  <ArrowUpRightIcon className="w-4 h-4 text-white" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedMessage("");
                    setError("");
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] px-6 text-sm font-semibold text-[var(--ink)] transition-colors cursor-pointer"
                >
                  <span>Use another email</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Reset your password.
              </h1>
              <p className="text-sm text-[var(--muted)] mt-1.5 mb-7 leading-relaxed">
                Enter the email address associated with your Voya account and we
                will send you a link to choose a new password.
              </p>

              <form onSubmit={handleSubmit} className="space-y-5">
                <label className="block text-sm font-semibold text-[var(--ink)]">
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 text-sm font-normal text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors focus:border-[var(--ink)] rounded-none"
                  />
                </label>

                {error && (
                  <p
                    role="alert"
                    className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white px-7 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed group"
                >
                  <span>{busy ? "Sending…" : "Send reset link"}</span>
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
