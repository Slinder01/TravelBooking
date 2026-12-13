"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { MailIcon } from "@/components/ui/icons";

export function EmailVerificationBanner() {
  const { user, refresh } = useAuth();
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "warning";
    text: string;
  } | null>(null);

  if (!user || user.emailVerified !== false) {
    return null;
  }

  async function handleResend() {
    setSending(true);
    setFeedback(null);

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
        const cooldownMsg =
          messageText || "Please wait a moment before requesting another link.";
        setFeedback({ tone: "warning", text: cooldownMsg });
        toast.info(cooldownMsg);
        return;
      }

      if (response.status === 400 && messageText?.toLowerCase().includes("already verified")) {
        await refresh();
        toast.success("Your email address is already verified.");
        return;
      }

      if (!response.ok) {
        const errMsg = messageText || "Could not send a verification link right now.";
        setFeedback({ tone: "warning", text: errMsg });
        toast.error(errMsg);
        return;
      }

      const sentMsg =
        messageText || "A new verification link has been sent to your email.";
      setFeedback({ tone: "info", text: sentMsg });
      toast.success("Verification email sent", { description: sentMsg });
    } catch {
      const errMsg = "Could not send a verification link right now.";
      setFeedback({ tone: "warning", text: errMsg });
      toast.error(errMsg);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="status"
      className="w-full border-b border-[var(--status-hold)]/30 bg-[var(--status-hold-bg)] text-[var(--ink)]"
    >
      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 text-sm">
          <MailIcon className="w-4 h-4 text-[var(--status-hold)] shrink-0 mt-0.5 sm:mt-0" />
          <p className="leading-snug">
            <span className="font-semibold">Confirm your email address.</span>{" "}
            <span className="text-[var(--ink)]/80">
              {feedback
                ? feedback.text
                : "Verify your email to unlock flight and hotel bookings."}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleResend}
          disabled={sending}
          className="h-9 px-4 rounded-full border border-[var(--ink)] bg-white hover:bg-[var(--ink)] hover:text-white text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 self-start sm:self-center"
        >
          {sending ? "Sending…" : "Resend verification link"}
        </button>
      </div>
    </div>
  );
}
