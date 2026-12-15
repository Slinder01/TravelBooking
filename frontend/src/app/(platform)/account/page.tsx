"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AccountLoadingSkeleton,
  AccountPassportHeader,
  AccountSignInPrompt,
  DeactivateAccountModal,
  PasswordRequiredBanner,
  PasswordSecurityForm,
  ProfileDetailsForm,
} from "@/components/account/account-sections";
import { PageTransition } from "@/components/ui/page-transition";
import { useAuth } from "@/components/providers/auth-provider";
import { useCurrency } from "@/components/providers/currency-provider";
import { accountRequest, fetchMyProfile } from "@/lib/account-api";
import {
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from "@/lib/currency-config";
import { SessionUser } from "@/types/flights";
import { cn } from "@/lib/utils";

function resolveCurrencyChoice(raw?: string): SupportedCurrency {
  const upper = (raw || "EGP").toUpperCase();
  return SUPPORTED_CURRENCIES.includes(upper as SupportedCurrency)
    ? (upper as SupportedCurrency)
    : "EGP";
}

function AccountContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isLoading, refresh, clearUser } = useAuth();
  const { currency: activeCurrency, setCurrency: setGlobalCurrency } = useCurrency();

  const [profile, setProfile] = useState<SessionUser | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredCurrency, setPreferredCurrency] = useState<SupportedCurrency>(activeCurrency);
  const prevActiveCurrencyRef = useRef<SupportedCurrency>(activeCurrency);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  const passwordRequired =
    params.get("password") === "required" || Boolean(user?.mustChangePassword);

  useEffect(() => {
    if (prevActiveCurrencyRef.current !== activeCurrency) {
      prevActiveCurrencyRef.current = activeCurrency;
      setPreferredCurrency(activeCurrency);
    }
  }, [activeCurrency]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchMyProfile()
      .then((value) => {
        if (!active) return;
        setProfile(value);
        setName(value.name || "");
        setPhone(value.phone || "");
        setPreferredCurrency(resolveCurrencyChoice(value.preferredCurrency));
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load your profile.");
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      toast.success(success);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      const trimmedPhone = phone.trim();
      const payload = await accountRequest<{ user?: SessionUser }>("/api/users/me", "PATCH", {
        name: name.trim(),
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        preferredCurrency,
      });
      const updated = (payload.user ?? payload) as SessionUser;
      setProfile((prev) => (prev ? { ...prev, ...updated } : updated));
      setGlobalCurrency(preferredCurrency);
      await refresh();
    }, "Your profile has been updated.");
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      await accountRequest("/api/auth/change-password", "PATCH", {
        currentPassword,
        newPassword,
      });
      clearUser();
      router.replace("/login");
      router.refresh();
    }, "Password updated. Sign in again with your new password.");
  }

  async function resendVerification() {
    setResendingVerification(true);
    setError("");
    setMessage("");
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
        setError(cooldownMsg);
        toast.info(cooldownMsg);
        return;
      }

      if (!response.ok) {
        const errMsg = messageText || "Could not resend verification link.";
        setError(errMsg);
        toast.error(errMsg);
        return;
      }

      const sentMsg =
        messageText || "A new verification link has been sent to your email.";
      setMessage(sentMsg);
      toast.success("Verification email sent", { description: sentMsg });
    } catch {
      const errMsg = "Could not resend verification link.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setResendingVerification(false);
    }
  }

  async function confirmDeactivate() {
    setShowDeactivateModal(false);
    await run(async () => {
      await accountRequest("/api/users/me", "DELETE");
      clearUser();
      router.replace("/");
      router.refresh();
    }, "Your account has been deactivated.");
  }

  if (isLoading) return <AccountLoadingSkeleton />;
  if (!user) return <AccountSignInPrompt />;

  return (
    <PageTransition>
      <main className="flex-1 px-4 sm:px-12 lg:px-[60px] py-10 sm:py-16 bg-white">
        <div className="max-w-[1440px] mx-auto space-y-10">
          <AccountPassportHeader
            displayName={profile?.name || user.name}
            displayEmail={profile?.email || user.email}
            role={user.role}
            passwordRequired={passwordRequired}
            emailVerified={profile?.emailVerified ?? user.emailVerified}
            onResendVerification={resendVerification}
            resendingVerification={resendingVerification}
          />

          {passwordRequired && <PasswordRequiredBanner />}

          {(error || message) && (
            <p
              role={error ? "alert" : "status"}
              className={cn(
                "border px-4 py-3 text-sm",
                error
                  ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]"
                  : "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"
              )}
            >
              {error || message}
            </p>
          )}

          <div className="grid lg:grid-cols-2 gap-8 items-start">
            {!passwordRequired && (
              <ProfileDetailsForm
                name={name}
                setName={setName}
                displayEmail={profile?.email || user.email}
                phone={phone}
                setPhone={setPhone}
                preferredCurrency={preferredCurrency}
                setPreferredCurrency={setPreferredCurrency}
                busy={busy}
                onSubmit={saveProfile}
              />
            )}

            <PasswordSecurityForm
              passwordRequired={passwordRequired}
              currentPassword={currentPassword}
              setCurrentPassword={setCurrentPassword}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              busy={busy}
              onSubmit={changePassword}
            />
          </div>

          {!passwordRequired && user.role === "REGISTERED_USER" && (
            <section className="border border-[var(--rule)] bg-white p-7 sm:p-8 rounded-none rounded-br-[28px] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-2xl">
                <h2 className="text-xl font-bold text-[var(--ink)]">Deactivate account</h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  You can deactivate your account once you have no upcoming confirmed reservations.
                  Your profile details will be anonymized and cannot be restored from here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeactivateModal(true)}
                disabled={busy}
                className="h-11 px-6 rounded-full border border-[var(--status-alert)] text-sm font-semibold text-[var(--status-alert)] hover:bg-[var(--status-alert-bg)] transition-colors cursor-pointer disabled:opacity-45 shrink-0 self-start sm:self-center"
              >
                Deactivate account
              </button>
            </section>
          )}
        </div>
      </main>

      {user.role === "REGISTERED_USER" && (
        <DeactivateAccountModal
          open={showDeactivateModal}
          busy={busy}
          onClose={() => setShowDeactivateModal(false)}
          onConfirm={confirmDeactivate}
        />
      )}
    </PageTransition>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-16 flex-1 w-full">
          <div className="h-64 bg-[var(--panel-gray)] animate-pulse rounded-none rounded-br-[25px]" />
        </div>
      }
    >
      <AccountContent />
    </Suspense>
  );
}
