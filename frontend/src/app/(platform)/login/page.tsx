"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { m } from "motion/react";
import { toast } from "sonner";
import { ArrowLeftIcon, ArrowUpRightIcon, MapPinIcon } from "@/components/ui/icons";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import { PageTransition } from "@/components/ui/page-transition";
import { PasswordField } from "@/components/ui/password-field";
import { useAuth } from "@/components/providers/auth-provider";

const HERO_PHOTO =
  "https://images.unsplash.com/photo-1561714645-2b6505711ee0?auto=format&fit=crop&w=1400&q=80";

type ApiPayload = {
  message?: string | string[];
  user?: { role?: string; mustChangePassword?: boolean; name?: string };
};

function sanitizeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\/(?!\/)[^\\]*$/.test(trimmed) && !trimmed.startsWith("/login")) {
    return trimmed;
  }
  return null;
}

function resolvePostLoginDestination(
  user: ApiPayload["user"],
  returnTo: string | null
): string {
  if (user?.mustChangePassword) return "/account?password=required";
  if (returnTo) return returnTo;
  const roleMap: Record<string, string> = {
    ADMINISTRATOR: "/admin",
    AIRLINE_MODERATOR: "/moderator/airline",
    HOTEL_MODERATOR: "/hotels/manage",
  };
  return (user?.role && roleMap[user.role]) || "/account";
}

async function authRequest(path: string, body: unknown): Promise<ApiPayload> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as ApiPayload;
    const message = Array.isArray(errPayload.message)
      ? errPayload.message.join(". ")
      : errPayload.message;
    throw new Error(message || "We couldn’t complete that request. Please try again.");
  }
  return (await response.json().catch(() => ({}))) as ApiPayload;
}

function LoginHeroShowcase({ returnTo }: { returnTo: string | null }) {
  return (
    <section className="lg:col-span-7 relative min-h-[340px] sm:min-h-[440px] lg:min-h-[600px] overflow-hidden rounded-none rounded-br-[35px] bg-[var(--ink)] flex flex-col justify-between p-8 sm:p-12 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={HERO_PHOTO}
        alt="Cairo Nile waterfront at golden hour"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/25" />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <Link
          href="/flights"
          className="inline-flex items-center gap-2.5 text-sm font-medium text-white/90 hover:text-white transition-colors group"
        >
          <span className="w-8 h-8 rounded-full border border-white/35 group-hover:border-white flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Explore flights</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85">
          <MapPinIcon className="w-3.5 h-3.5" />
          <span>Cairo, Egypt</span>
        </span>
      </div>

      <div className="relative z-10 max-w-xl pt-16">
        <h1 className="text-[clamp(38px,4.4vw,62px)] leading-[1.0] tracking-[-0.025em] font-bold">
          Travel starts where you are
          <span className="text-[var(--terracotta)]">.</span>
        </h1>
        <p className="mt-5 text-base sm:text-lg leading-relaxed text-white/85 max-w-md">
          Sign in to manage flights, hotel stays, day-by-day itineraries, and your
          travel stories in one workspace.
        </p>
        {returnTo && (
          <div className="mt-6 inline-flex items-center gap-2 border border-white/25 bg-black/40 backdrop-blur-sm px-4 py-2 text-xs text-white/90">
            <span>Sign in to continue to your previous page.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function AuthTabBar({
  mode,
  onSelectMode,
}: {
  mode: "login" | "register";
  onSelectMode: (next: "login" | "register") => void;
}) {
  return (
    <div
      className="flex gap-8 border-b border-[var(--rule)] mb-8"
      role="tablist"
      aria-label="Account access"
    >
      {(
        [
          ["login", "Sign in"],
          ["register", "Create account"],
        ] as const
      ).map(([key, label]) => {
        const active = mode === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectMode(key)}
            className={`relative pb-4 text-sm font-semibold transition-colors cursor-pointer ${
              active ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            {label}
            {active && (
              <m.span
                layoutId="authTabIndicator"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink)]"
                transition={{ type: "spring", stiffness: 450, damping: 34 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

function AuthStatusBanners({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]"
        >
          {error}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="border border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] px-4 py-3 text-sm text-[var(--status-confirmed)]"
        >
          {notice}
        </p>
      )}
    </>
  );
}

function AuthSubmitLabel({ busy, isRegister }: { busy: boolean; isRegister: boolean }) {
  if (busy) return "Please wait…";
  return isRegister ? "Create account" : "Sign in";
}

function AuthFormFields({
  isRegister,
  name,
  email,
  password,
  termsAccepted,
  busy,
  error,
  notice,
  onNameChange,
  onEmailChange,
  onPasswordChange,
  onTermsChange,
  onSubmit,
}: {
  isRegister: boolean;
  name: string;
  email: string;
  password: string;
  termsAccepted: boolean;
  busy: boolean;
  error: string;
  notice: string;
  onNameChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onPasswordChange: (val: string) => void;
  onTermsChange: (val: boolean) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {isRegister && (
        <label className="block text-sm font-semibold text-[var(--ink)]">
          Full name
          <input
            type="text"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            autoComplete="name"
            required
            minLength={2}
            placeholder="Nour El-Din"
            className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 text-sm font-normal text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors focus:border-[var(--ink)] rounded-none"
          />
        </label>
      )}

      <label className="block text-sm font-semibold text-[var(--ink)]">
        Email address
        <input
          type="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          autoComplete="email"
          required
          placeholder="you@example.com"
          className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 text-sm font-normal text-[var(--ink)] placeholder:text-[var(--muted)] outline-none transition-colors focus:border-[var(--ink)] rounded-none"
        />
      </label>

      <div>
        <PasswordField
          label="Password"
          value={password}
          onChange={onPasswordChange}
          autoComplete={isRegister ? "new-password" : "current-password"}
          required
          minLength={isRegister ? 8 : 1}
          placeholder={isRegister ? "Create a password" : "Enter your password"}
          showChecklist={isRegister}
        />
        {!isRegister && (
          <div className="mt-2 flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] underline-offset-4 hover:underline transition-colors"
            >
              Forgot password?
            </Link>
          </div>
        )}
      </div>

      {isRegister && (
        <EditorialCheckbox
          checked={termsAccepted}
          onChange={onTermsChange}
          className="pt-1"
        >
          <span className="text-sm leading-snug text-[var(--muted)]">
            I accept the Voya terms of service and privacy policy.
          </span>
        </EditorialCheckbox>
      )}

      <AuthStatusBanners error={error} notice={notice} />

      <button
        type="submit"
        disabled={busy || (isRegister && !termsAccepted)}
        className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white px-7 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed group"
      >
        <span>
          <AuthSubmitLabel busy={busy} isRegister={isRegister} />
        </span>
        <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </button>
    </form>
  );
}

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAuth();

  const urlMode = searchParams.get("mode") === "register" ? "register" : "login";
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));

  const [modeState, setModeState] = useState<{ base: "login" | "register"; value: "login" | "register" }>({
    base: urlMode,
    value: urlMode,
  });
  const mode = modeState.base === urlMode ? modeState.value : urlMode;
  const setMode = (next: "login" | "register") => setModeState({ base: urlMode, value: next });

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isRegister = mode === "register";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const payload = await authRequest(
        `/api/auth/${isRegister ? "register" : "login"}`,
        isRegister
          ? { name: name.trim(), email: email.trim(), password, termsAccepted }
          : { email: email.trim(), password, ...(returnTo ? { returnTo } : {}) }
      );

      if (isRegister) {
        setMode("login");
        setPassword("");
        setNotice(
          "Your account is ready. Check your inbox for a verification link, then sign in to continue."
        );
        toast.success("Account created", {
          description: "Check your email to verify your address, then sign in.",
        });
        return;
      }

      await refresh();
      toast.success(`Welcome back${payload.user?.name ? `, ${payload.user.name}` : ""}`);
      router.replace(resolvePostLoginDestination(payload.user, returnTo));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition>
      <main className="flex-1 w-full bg-white px-4 sm:px-12 lg:px-[60px] py-10 sm:py-16">
        <div className="max-w-[1440px] mx-auto grid lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <LoginHeroShowcase returnTo={returnTo} />

          <section className="lg:col-span-5 flex flex-col justify-center">
            <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[30px] p-7 sm:p-10 shadow-[0_12px_36px_rgba(32,33,33,0.05)]">
              <AuthTabBar
                mode={mode}
                onSelectMode={(next) => {
                  setMode(next);
                  setError("");
                  setNotice("");
                }}
              />

              <h2 className="text-[28px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                {isRegister ? "Create your account." : "Welcome back."}
              </h2>
              <p className="text-sm text-[var(--muted)] mt-1.5 mb-7">
                {isRegister
                  ? "Enter your details below to get started with Voya."
                  : "Use the email and password linked to your Voya profile."}
              </p>

              <AuthFormFields
                isRegister={isRegister}
                name={name}
                email={email}
                password={password}
                termsAccepted={termsAccepted}
                busy={busy}
                error={error}
                notice={notice}
                onNameChange={setName}
                onEmailChange={setEmail}
                onPasswordChange={setPassword}
                onTermsChange={setTermsAccepted}
                onSubmit={submit}
              />
            </div>
          </section>
        </div>
      </main>
    </PageTransition>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-16 flex-1 w-full">
          <div className="grid lg:grid-cols-12 gap-10 animate-pulse">
            <div className="lg:col-span-7 h-[560px] bg-[var(--panel-gray)] rounded-none rounded-br-[35px]" />
            <div className="lg:col-span-5 h-[560px] bg-[var(--panel-gray)] rounded-none rounded-br-[30px]" />
          </div>
        </div>
      }
    >
      <AuthForm />
    </Suspense>
  );
}
