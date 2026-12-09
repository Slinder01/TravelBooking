"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";

type ApiPayload = { message?: string | string[]; user?: { role?: string; mustChangePassword?: boolean }; redirectTo?: string };

async function request(path: string, body: unknown): Promise<ApiPayload> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(". ") : payload.message;
    throw new Error(message || "We couldn’t complete that request. Please try again.");
  }
  return payload;
}

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAuth();
  const [mode, setMode] = useState(searchParams.get("mode") === "register" ? "register" : "login");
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
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = await request(`/api/auth/${isRegister ? "register" : "login"}`, isRegister
        ? { name: name.trim(), email: email.trim(), password, termsAccepted }
        : { email: email.trim(), password });
      if (isRegister) {
        setMode("login");
        setNotice("Your account is ready. Sign in to continue.");
      } else {
        await refresh();
        const destination = payload.user?.mustChangePassword
          ? "/account?password=required"
          : payload.user?.role === "ADMINISTRATOR"
            ? "/admin"
            : payload.user?.role === "AIRLINE_MODERATOR"
              ? "/airline/dashboard"
              : payload.user?.role === "HOTEL_MODERATOR"
                ? "/hotel/dashboard"
                : "/account";
        router.replace(destination);
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <main className="flex-1 w-full px-6 sm:px-12 lg:px-[60px] py-16 sm:py-24">
      <div className="max-w-[1180px] mx-auto grid lg:grid-cols-[1fr_460px] gap-14 lg:gap-24 items-start">
        <section className="pt-2">
          <p className="text-sm text-[var(--muted)] mb-5">Your Voya account</p>
          <h1 className="text-[clamp(42px,5vw,72px)] leading-[0.98] tracking-[-0.02em] font-bold max-w-[650px]">Travel starts where you are.</h1>
          <p className="mt-7 text-lg leading-snug text-[var(--muted)] max-w-[480px]">Sign in to manage your profile and reservations, or create an account when you’re ready.</p>
          <Link href="/" className="inline-flex mt-9 text-sm font-semibold underline underline-offset-4">Continue exploring flights</Link>
        </section>

        <section className="border-t border-[var(--ink)] pt-6">
          <div className="flex gap-8 border-b border-[var(--rule)] mb-8" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={!isRegister} onClick={() => { setMode("login"); setError(""); setNotice(""); }} className={`pb-4 text-sm font-semibold ${!isRegister ? "border-b-2 border-[var(--ink)]" : "text-[var(--muted)]"}`}>Sign in</button>
            <button type="button" role="tab" aria-selected={isRegister} onClick={() => { setMode("register"); setError(""); setNotice(""); }} className={`pb-4 text-sm font-semibold ${isRegister ? "border-b-2 border-[var(--ink)]" : "text-[var(--muted)]"}`}>Create account</button>
          </div>
          <h2 className="text-[28px] font-bold tracking-[-0.02em] mb-2">{isRegister ? "A little more personal." : "Welcome back."}</h2>
          <p className="text-sm text-[var(--muted)] mb-7">{isRegister ? "Create a traveler account with your email." : "Use the email and password linked to your account."}</p>
          <form onSubmit={submit} className="space-y-5">
            {isRegister && <Field label="Full name" value={name} onChange={setName} autoComplete="name" required minLength={1} />}
            <Field label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" required />
            <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete={isRegister ? "new-password" : "current-password"} required minLength={isRegister ? 8 : 1} hint={isRegister ? "At least 8 characters, with a letter and a number." : undefined} />
            {isRegister && <label className="flex items-start gap-3 text-sm leading-snug text-[var(--muted)]"><input type="checkbox" checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} required className="mt-0.5 accent-[var(--ink)]" />I accept the terms and privacy policy.</label>}
            {error && <p role="alert" className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-4 py-3 text-sm text-[var(--status-alert)]">{error}</p>}
            {notice && <p role="status" className="border border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] px-4 py-3 text-sm text-[var(--status-confirmed)]">{notice}</p>}
            <button disabled={busy || (isRegister && !termsAccepted)} className="h-12 rounded-full bg-[var(--ink)] text-white px-7 text-sm font-bold disabled:opacity-50">{busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}</button>
          </form>
        </section>
      </div>
    </main>
  );
}

function Field({ label, value, onChange, type = "text", hint, ...props }: { label: string; value: string; onChange: (value: string) => void; type?: string; autoComplete?: string; required?: boolean; minLength?: number; hint?: string }) {
  return <label className="block text-sm font-semibold">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 font-normal outline-none focus:border-[var(--ink)]" />{hint && <span className="block mt-2 text-xs font-normal text-[var(--muted)]">{hint}</span>}</label>;
}

export default function LoginPage() {
  return <Suspense fallback={<div className="flex-1 min-h-[50vh]" />}><AuthForm /></Suspense>;
}
