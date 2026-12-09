"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { SessionUser } from "@/types/flights";

async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, { method, credentials: "include", headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(Array.isArray(payload.message) ? payload.message.join(". ") : payload.message || "Request failed. Please try again.");
  return payload;
}

function AccountContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, refresh, logout } = useAuth();
  const [profile, setProfile] = useState<SessionUser | null>(null);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [currency, setCurrency] = useState("USD");
  const [currentPassword, setCurrentPassword] = useState(""); const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const passwordRequired = params.get("password") === "required" || user?.mustChangePassword;

  useEffect(() => {
    if (!user) return;
    api("/api/users/me").then((data) => {
      const value = data as SessionUser;
      setProfile(value); setName(value.name || ""); setPhone(value.phone || ""); setCurrency(value.preferredCurrency || "USD");
    }).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load your profile."));
  }, [user]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); setMessage(success); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); }
    finally { setBusy(false); }
  }
  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      const payload = await api("/api/users/me", "PATCH", { name: name.trim(), ...(phone ? { phone } : {}), preferredCurrency: currency });
      const updated = payload.user as SessionUser; setProfile((prev) => prev ? { ...prev, ...updated } : updated); await refresh();
    }, "Your profile has been updated.");
  }
  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      await api("/api/auth/change-password", "PATCH", { currentPassword, newPassword });
      await logout(); router.replace("/login"); router.refresh();
    }, "Password changed. Sign in again with your new password.");
  }
  async function deactivate() {
    if (!window.confirm("Deactivate your account? Your profile details will be anonymized. This can’t be undone here.")) return;
    await run(async () => { await api("/api/users/me", "DELETE"); await logout(); router.replace("/"); router.refresh(); }, "Your account has been deactivated.");
  }

  if (!user) return <main className="flex-1 px-6 py-20"><section className="max-w-2xl mx-auto"><p className="text-sm text-[var(--muted)] mb-4">Your account</p><h1 className="text-5xl font-bold tracking-[-0.02em]">Sign in to manage your details.</h1><Link className="inline-flex mt-8 h-12 items-center rounded-full bg-[var(--ink)] px-6 text-sm font-bold text-white" href="/login">Sign in</Link></section></main>;

  return <main className="flex-1 px-6 sm:px-12 lg:px-[60px] py-12 sm:py-20"><div className="max-w-[1120px] mx-auto">
    <p className="text-sm text-[var(--muted)] mb-4">Account / {user.role === "ADMINISTRATOR" ? "Administrator" : "Traveler"}</p>
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[var(--ink)] pb-8"><div><h1 className="text-[clamp(40px,5vw,64px)] font-bold tracking-[-0.02em] leading-none">Your profile</h1><p className="mt-4 text-[var(--muted)]">Manage your personal information and sign-in security.</p></div><span className="text-sm text-[var(--muted)]">{profile?.email || user.email}</span></div>
    {passwordRequired && <div className="mt-8 border border-[var(--status-hold)] bg-[var(--status-hold-bg)] px-5 py-4 text-sm text-[var(--ink)]">A password change is required before you continue. Set a new password below, then sign in again.</div>}
    {(error || message) && <p role={error ? "alert" : "status"} className={`mt-6 border px-4 py-3 text-sm ${error ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]" : "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"}`}>{error || message}</p>}
    <div className="grid lg:grid-cols-2 gap-x-20 gap-y-14 mt-10">
      {!passwordRequired && <form onSubmit={saveProfile} className="border-t border-[var(--rule)] pt-5 space-y-5"><h2 className="text-2xl font-bold tracking-[-0.02em]">Personal details</h2><AccountField label="Full name" value={name} setValue={setName} required minLength={2} /><AccountField label="Email" value={profile?.email || user.email} setValue={() => {}} disabled /><AccountField label="Phone" value={phone} setValue={setPhone} type="tel" placeholder="+201001234567" /><label className="block text-sm font-semibold">Preferred currency<select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 font-normal">{["USD", "EUR", "GBP", "EGP"].map((code) => <option key={code}>{code}</option>)}</select></label><button disabled={busy} className="h-12 rounded-full bg-[var(--ink)] text-white px-7 text-sm font-bold disabled:opacity-50">Save profile</button></form>}
      <form onSubmit={changePassword} className="border-t border-[var(--rule)] pt-5 space-y-5"><h2 className="text-2xl font-bold tracking-[-0.02em]">{passwordRequired ? "Set a new password" : "Password & security"}</h2>{!passwordRequired && <AccountField label="Current password" value={currentPassword} setValue={setCurrentPassword} type="password" required />}<AccountField label={passwordRequired ? "Temporary password" : "New password"} value={newPassword} setValue={setNewPassword} type="password" required minLength={8} hint="At least 8 characters, with a letter and a number."/><button disabled={busy} className="h-12 rounded-full bg-[var(--ink)] text-white px-7 text-sm font-bold disabled:opacity-50">{passwordRequired ? "Change password" : "Update password"}</button><p className="text-xs text-[var(--muted)]">For your protection, changing a password signs you out of this session.</p></form>
    </div>
    {!passwordRequired && <section className="mt-16 border-t border-[var(--rule)] pt-6 max-w-2xl"><h2 className="text-xl font-bold">Deactivate account</h2><p className="mt-2 text-sm text-[var(--muted)] leading-relaxed">You can deactivate your account when there are no upcoming confirmed reservations. The service will anonymize your personal profile details.</p><button onClick={deactivate} disabled={busy} className="mt-5 h-11 rounded-full border border-[var(--status-alert)] px-5 text-sm font-semibold text-[var(--status-alert)] hover:bg-[var(--status-alert-bg)] disabled:opacity-50">Deactivate my account</button></section>}
  </div></main>;
}

function AccountField({ label, value, setValue, type = "text", hint, ...rest }: { label: string; value: string; setValue: (value: string) => void; type?: string; hint?: string; required?: boolean; disabled?: boolean; minLength?: number; placeholder?: string }) {
  return <label className="block text-sm font-semibold">{label}<input type={type} value={value} onChange={(event) => setValue(event.target.value)} {...rest} className="mt-2 block w-full h-12 border border-[var(--rule)] bg-white px-4 font-normal outline-none focus:border-[var(--ink)] disabled:bg-[var(--panel-gray)] disabled:text-[var(--muted)]"/>{hint && <span className="mt-2 block text-xs font-normal text-[var(--muted)]">{hint}</span>}</label>;
}

export default function AccountPage() { return <Suspense fallback={<div className="min-h-[50vh]"/>}><AccountContent/></Suspense>; }
