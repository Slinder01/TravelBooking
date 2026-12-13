"use client";

import Link from "next/link";
import {
  ArrowUpRightIcon,
  CheckIcon,
  DangerTriangleIcon,
  MailIcon,
  RestartIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import {
  EditorialConfirmDialog,
  SlidingTabIndicator,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import { PageTransition } from "@/components/ui/page-transition";
import { PasswordField } from "@/components/ui/password-field";
import {
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from "@/lib/currency-config";
import { cn } from "@/lib/utils";

const ROLE_LABELS: Record<string, string> = {
  REGISTERED_USER: "Traveler",
  AIRLINE_MODERATOR: "Airline Partner",
  HOTEL_MODERATOR: "Hotel Partner",
  ADMINISTRATOR: "Administrator",
};

function getInitials(name?: string, email?: string): string {
  const source = (name || email || "V").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function getQuickLinks(role: string) {
  if (role === "ADMINISTRATOR") {
    return [
      { label: "Administration Console", href: "/admin" },
      { label: "Saved & Favourites", href: "/favourites" },
    ];
  }
  if (role === "AIRLINE_MODERATOR") {
    return [
      { label: "Airline Partner Console", href: "/moderator/airline" },
      { label: "Saved & Favourites", href: "/favourites" },
    ];
  }
  if (role === "HOTEL_MODERATOR") {
    return [
      { label: "Hotel Partner Console", href: "/hotels/manage" },
      { label: "Saved & Favourites", href: "/favourites" },
    ];
  }
  return [
    { label: "Flight Bookings", href: "/bookings/flights" },
    { label: "Hotel Bookings", href: "/hotel-bookings" },
    { label: "My Itineraries", href: "/itineraries/mine" },
    { label: "Saved & Favourites", href: "/favourites" },
  ];
}

export function AccountLoadingSkeleton() {
  return (
    <main className="flex-1 px-4 sm:px-12 lg:px-[60px] py-12">
      <div className="max-w-[1440px] mx-auto space-y-8 animate-pulse">
        <div className="h-16 w-80 bg-[var(--panel-gray)]" />
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="h-96 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
          <div className="h-96 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
        </div>
      </div>
    </main>
  );
}

export function AccountSignInPrompt() {
  return (
    <PageTransition>
      <main className="flex-1 px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24">
        <section className="max-w-2xl mx-auto border border-[var(--rule)] bg-white p-8 sm:p-12 rounded-none rounded-br-[30px]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Account Access
          </p>
          <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)]">
            Sign in to manage your profile.
          </h1>
          <p className="mt-4 text-sm text-[var(--muted)] leading-relaxed">
            Access your personal details, currency preferences, and sign-in security settings.
          </p>
          <Link
            href="/login?returnTo=/account"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-7 text-sm font-bold text-white transition-colors"
          >
            <span>Sign in</span>
            <ArrowUpRightIcon className="w-4 h-4 text-white" />
          </Link>
        </section>
      </main>
    </PageTransition>
  );
}

export function AccountPassportHeader({
  displayName,
  displayEmail,
  role,
  passwordRequired,
  emailVerified,
  onResendVerification,
  resendingVerification = false,
}: {
  displayName: string;
  displayEmail: string;
  role: string;
  passwordRequired: boolean;
  emailVerified?: boolean;
  onResendVerification?: () => void;
  resendingVerification?: boolean;
}) {
  const roleLabel = ROLE_LABELS[role] || "Traveler";
  const quickLinks = getQuickLinks(role);

  return (
    <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--ink)] pb-8">
      <div className="flex items-start gap-5">
        <div className="w-16 h-16 rounded-none rounded-br-[18px] bg-[var(--ink)] text-white flex items-center justify-center text-xl font-bold tracking-tight shrink-0">
          {getInitials(displayName, displayEmail)}
        </div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-full border border-[var(--rule)] bg-[var(--panel-gray)] text-xs font-semibold text-[var(--ink)]">
              {roleLabel}
            </span>
            <span className="text-xs text-[var(--muted)]">{displayEmail}</span>
            {emailVerified === true && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--status-confirmed)]/30 bg-[var(--status-confirmed-bg)] text-xs font-semibold text-[var(--status-confirmed)]">
                <CheckIcon className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            )}
            {emailVerified === false && (
              <>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--status-hold)]/35 bg-[var(--status-hold-bg)] text-xs font-semibold text-[var(--status-hold)]">
                  <MailIcon className="w-3.5 h-3.5" />
                  <span>Unverified</span>
                </span>
                {onResendVerification && (
                  <button
                    type="button"
                    onClick={onResendVerification}
                    disabled={resendingVerification}
                    className="text-xs font-semibold text-[var(--ink)] underline underline-offset-4 hover:text-[var(--terracotta)] transition-colors cursor-pointer disabled:opacity-45"
                  >
                    {resendingVerification ? "Sending…" : "Resend verification link"}
                  </button>
                )}
              </>
            )}
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)] leading-none">
            {displayName}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Manage your personal details, currency preference, and sign-in security.
          </p>
        </div>
      </div>

      {!passwordRequired && (
        <div className="flex flex-wrap items-center gap-2.5">
          {quickLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="h-10 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>{item.label}</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5" />
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}

export function ProfileDetailsForm({
  name,
  setName,
  displayEmail,
  phone,
  setPhone,
  preferredCurrency,
  setPreferredCurrency,
  busy,
  onSubmit,
}: {
  name: string;
  setName: (v: string) => void;
  displayEmail: string;
  phone: string;
  setPhone: (v: string) => void;
  preferredCurrency: SupportedCurrency;
  setPreferredCurrency: (c: SupportedCurrency) => void;
  busy: boolean;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="border border-[var(--rule)] bg-white p-7 sm:p-8 rounded-none rounded-br-[28px] space-y-5"
    >
      <div className="pb-4 border-b border-[var(--rule)]">
        <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
          Personal details
        </h2>
        <p className="text-xs text-[var(--muted)] mt-1">
          Keep your contact information and display currency up to date.
        </p>
      </div>

      <label className="block text-sm font-semibold text-[var(--ink)]">
        Full name
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 text-sm font-normal outline-none focus:border-[var(--ink)] rounded-none"
        />
      </label>

      <label className="block text-sm font-semibold text-[var(--ink)]">
        Email address
        <input
          type="email"
          value={displayEmail}
          disabled
          className="mt-2 block w-full h-12 border border-[var(--rule)] bg-[var(--panel-gray)] px-4 text-sm font-normal text-[var(--muted)] rounded-none cursor-not-allowed"
        />
      </label>

      <label className="block text-sm font-semibold text-[var(--ink)]">
        Phone number
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+201001234567"
          className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 text-sm font-normal outline-none focus:border-[var(--ink)] rounded-none tabular-nums"
        />
      </label>

      <div className="space-y-2">
        <span className="block text-sm font-semibold text-[var(--ink)]">
          Preferred currency
        </span>
        <div
          role="group"
          aria-label="Preferred display currency"
          className="inline-flex items-center p-1 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)]"
        >
          {SUPPORTED_CURRENCIES.map((code) => {
            const selected = preferredCurrency === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={selected}
                onClick={() => setPreferredCurrency(code)}
                className={cn(
                  "relative px-5 py-2 rounded-full text-xs font-bold cursor-pointer",
                  TACTILE_BUTTON,
                  selected ? "text-white" : "text-[var(--muted)] hover:text-[var(--ink)]"
                )}
              >
                {selected && (
                  <SlidingTabIndicator
                    layoutId="account-currency-pill"
                    className="absolute inset-0 rounded-full bg-[var(--ink)]"
                  />
                )}
                <span className="relative z-10">{code}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-2">
        <button
          type="submit"
          disabled={busy}
          className={cn(
            "h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white px-7 text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45",
            TACTILE_BUTTON
          )}
        >
          {busy && <RestartIcon className="w-4 h-4 animate-spin" />}
          <span>{busy ? "Saving…" : "Save profile"}</span>
        </button>
      </div>
    </form>
  );
}

export function PasswordSecurityForm({
  passwordRequired,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  busy,
  onSubmit,
}: {
  passwordRequired: boolean;
  currentPassword: string;
  setCurrentPassword: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  busy: boolean;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="border border-[var(--rule)] bg-white p-7 sm:p-8 rounded-none rounded-br-[28px] space-y-5"
    >
      <div className="pb-4 border-b border-[var(--rule)]">
        <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
          {passwordRequired ? "Set your new password" : "Password & security"}
        </h2>
        <p className="text-xs text-[var(--muted)] mt-1">
          Changing your password signs you out across this device for protection.
        </p>
      </div>

      <PasswordField
        label={passwordRequired ? "Temporary password" : "Current password"}
        value={currentPassword}
        onChange={setCurrentPassword}
        autoComplete="current-password"
        required
        placeholder={passwordRequired ? "Enter temporary password" : "Enter current password"}
      />

      <PasswordField
        label="New password"
        value={newPassword}
        onChange={setNewPassword}
        autoComplete="new-password"
        required
        minLength={8}
        placeholder="Choose a strong new password"
        showChecklist
      />

      <div className="pt-2">
        <button
          type="submit"
          disabled={busy}
          className={cn(
            "h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white px-7 text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45",
            TACTILE_BUTTON
          )}
        >
          {busy && <RestartIcon className="w-4 h-4 animate-spin" />}
          <span>{busy ? "Updating…" : passwordRequired ? "Save new password" : "Update password"}</span>
        </button>
      </div>
    </form>
  );
}

export function PasswordRequiredBanner() {
  return (
    <div className="border border-[var(--status-hold)] bg-[var(--status-hold-bg)] px-5 py-4 text-sm text-[var(--ink)] flex items-start gap-3">
      <ShieldCheckIcon className="w-5 h-5 text-[var(--status-hold)] shrink-0 mt-0.5" />
      <p>
        A password update is required before continuing. Enter your temporary password and
        choose a new personal password below, then sign in again.
      </p>
    </div>
  );
}

export function DeactivateAccountModal({
  open,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <EditorialConfirmDialog
      isOpen={open}
      title="Deactivate your account?"
      description="Your personal profile will be anonymized and you will be signed out immediately. This cannot be undone from your account settings."
      icon={<DangerTriangleIcon className="w-5 h-5 text-[var(--status-alert)] shrink-0" />}
      confirmLabel="Confirm deactivation"
      busyLabel="Deactivating…"
      cancelLabel="Cancel"
      tone="danger"
      busy={busy}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
