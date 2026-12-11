"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";

type Account = { id: string; name: string; email: string; role: string; status: string; registeredAt?: string };
type Provider = { _id?: string; id?: string; name?: string; title?: string; iataCode?: string };
type Tab = "accounts" | "moderators" | "bookings" | "activity";

async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, { method, credentials: "include", headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(Array.isArray(payload.message) ? payload.message.join(". ") : payload.message || "Request failed. Please try again.");
  return payload;
}
const ROLE_LABELS: Record<string, string> = { REGISTERED_USER: "Traveler", AIRLINE_MODERATOR: "Airline moderator", HOTEL_MODERATOR: "Hotel moderator", ADMINISTRATOR: "Administrator" };
const roleName = (role: string) => ROLE_LABELS[role] || role;
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("accounts");
  const [accounts, setAccounts] = useState<Account[]>([]); const [totalAccounts, setTotalAccounts] = useState(0);
  const [search, setSearch] = useState(""); const [role, setRole] = useState(""); const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const [bookings, setBookings] = useState<{ hotelBookings: unknown[]; flightBookings: unknown[]; totals?: { hotel: number; flight: number } } | null>(null);
  const [logs, setLogs] = useState<{ items: Record<string, unknown>[]; total: number } | null>(null);
  const [airlines, setAirlines] = useState<Provider[]>([]); const [hotels, setHotels] = useState<Provider[]>([]);
  const [moderatorName, setModeratorName] = useState(""); const [moderatorEmail, setModeratorEmail] = useState(""); const [tempPassword, setTempPassword] = useState(""); const [moderatorRole, setModeratorRole] = useState("AIRLINE_MODERATOR"); const [providerId, setProviderId] = useState("");
  const [resetTarget, setResetTarget] = useState(""); const [resetPassword, setResetPassword] = useState("");
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);

  async function loadAccounts() {
    const query = new URLSearchParams({ page: String(page), limit: "20", ...(search ? { search } : {}), ...(role ? { role } : {}), ...(status ? { status } : {}) });
    const result = await api(`/api/admin/accounts?${query}`); setAccounts(result.items || []); setTotalAccounts(result.total || 0);
  }
  async function loadBookings() { setBookings(await api("/api/admin/bookings?page=1&limit=20")); }
  async function loadLogs() { setLogs(await api("/api/admin/audit-logs?page=1&limit=25")); }
  useEffect(() => {
    if (user?.role !== "ADMINISTRATOR") return;
    api("/api/admin/dashboard").catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load dashboard."));
    Promise.all([api("/api/airlines"), api("/api/hotels")]).then(([a, h]) => { setAirlines(Array.isArray(a) ? a : a.items || []); setHotels(Array.isArray(h) ? h : h.items || []); }).catch(() => {});
  }, [user]);
  useEffect(() => {
    if (user?.role !== "ADMINISTRATOR") return;
    setError("");
    const load = tab === "accounts" ? loadAccounts : tab === "bookings" ? loadBookings : tab === "activity" ? loadLogs : undefined;
    if (load) load().catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load records."));
  }, [tab, user, page, role, status]);

  async function action(fn: () => Promise<void>, done: string) { setBusy(true); setError(""); setNotice(""); try { await fn(); setNotice(done); } catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); } finally { setBusy(false); } }
  async function setAccountStatus(account: Account) {
    const path = account.status === "ACTIVE" ? "suspend" : "reactivate";
    await action(async () => { await api(`/api/admin/accounts/${account.id}/${path}`, "PATCH"); await loadAccounts(); }, account.status === "ACTIVE" ? "Account suspended." : "Account reactivated.");
  }
  async function resetAccountPassword(event: React.FormEvent) {
    event.preventDefault();
    await action(async () => { await api(`/api/admin/users/${resetTarget}/reset-password`, "POST", { temporaryPassword: resetPassword }); setResetTarget(""); setResetPassword(""); }, "Temporary password set. The account holder must change it at next sign-in.");
  }
  async function createModerator(event: React.FormEvent) {
    event.preventDefault();
    await action(async () => { await api("/api/admin/moderators", "POST", { name: moderatorName.trim(), email: moderatorEmail.trim(), temporaryPassword: tempPassword, role: moderatorRole, ...(moderatorRole === "AIRLINE_MODERATOR" ? { airlineId: providerId } : { hotelId: providerId }) }); setModeratorName(""); setModeratorEmail(""); setTempPassword(""); setProviderId(""); }, "Moderator account created. They’ll be prompted to change the temporary password.");
  }

  if (!user) return <AdminGate message="Sign in with an administrator account to open platform controls." />;
  if (user.role !== "ADMINISTRATOR") return <AdminGate message="This workspace is for administrators. Your account does not have access." />;
  const providers = moderatorRole === "AIRLINE_MODERATOR" ? airlines : hotels;

  return <main className="flex-1 px-6 sm:px-12 lg:px-[60px] py-12 sm:py-16"><div className="max-w-[1280px] mx-auto">
    <div className="flex flex-wrap justify-between items-end gap-6 border-b border-[var(--ink)] pb-8"><div><p className="text-sm text-[var(--muted)] mb-3">Voya / Platform controls</p><h1 className="text-[clamp(40px,5vw,64px)] font-bold tracking-[-0.02em] leading-none">Administration</h1><p className="mt-4 text-[var(--muted)]">Account access, service activity and platform oversight.</p></div><Link href="/account" className="text-sm font-semibold underline underline-offset-4">Your administrator profile</Link></div>
    <nav className="flex flex-wrap gap-x-8 gap-y-3 border-b border-[var(--rule)] mt-8" aria-label="Administration sections">{([ ["accounts", "Accounts"], ["moderators", "Moderators"], ["bookings", "Bookings"], ["activity", "Audit log"] ] as [Tab, string][]).map(([id, label]) => <button key={id} onClick={() => { setTab(id); setPage(1); setError(""); setNotice(""); }} className={`py-4 text-sm font-semibold border-b-2 ${tab === id ? "border-[var(--ink)] text-[var(--ink)]" : "border-transparent text-[var(--muted)]"}`}>{label}</button>)}</nav>
    {(error || notice) && <p role={error ? "alert" : "status"} className={`mt-6 border px-4 py-3 text-sm ${error ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]" : "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"}`}>{error || notice}</p>}

    {tab === "accounts" && <section className="pt-8"><div className="flex flex-wrap justify-between gap-5 items-end"><div><h2 className="text-2xl font-bold">Accounts</h2><p className="mt-1 text-sm text-[var(--muted)]">{totalAccounts} accounts in the current result set.</p></div><div className="flex flex-wrap gap-3"><input aria-label="Search accounts" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Search name or email" className="h-11 border border-[var(--rule)] px-4 text-sm"/><select aria-label="Filter by role" value={role} onChange={(e) => { setPage(1); setRole(e.target.value); }} className="h-11 border border-[var(--rule)] bg-white px-3 text-sm"><option value="">All roles</option><option value="REGISTERED_USER">Travelers</option><option value="AIRLINE_MODERATOR">Airline moderators</option><option value="HOTEL_MODERATOR">Hotel moderators</option><option value="ADMINISTRATOR">Administrators</option></select><select aria-label="Filter by status" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className="h-11 border border-[var(--rule)] bg-white px-3 text-sm"><option value="">All statuses</option><option>ACTIVE</option><option>SUSPENDED</option><option>DEACTIVATED</option></select></div></div>
      <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left text-sm"><thead><tr className="border-y border-[var(--rule)] text-[var(--muted)]"><th className="py-3 pr-4 font-medium">Account</th><th className="py-3 pr-4 font-medium">Role</th><th className="py-3 pr-4 font-medium">Status</th><th className="py-3 pr-4 font-medium">Joined</th><th className="py-3 font-medium">Actions</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.id} className="border-b border-[var(--rule)]"><td className="py-4 pr-4"><strong className="block font-semibold">{account.name}</strong><span className="text-xs text-[var(--muted)]">{account.email}</span></td><td className="py-4 pr-4">{roleName(account.role)}</td><td className="py-4 pr-4"><Status value={account.status}/></td><td className="py-4 pr-4 tabular-nums">{dateLabel(account.registeredAt)}</td><td className="py-4"><div className="flex flex-wrap gap-3"><button onClick={() => { setResetTarget(account.id); setResetPassword(""); }} className="underline underline-offset-4">Reset password</button>{account.role !== "ADMINISTRATOR" && account.status !== "DEACTIVATED" && <button disabled={busy} onClick={() => setAccountStatus(account)} className="underline underline-offset-4 text-[var(--status-alert)]">{account.status === "ACTIVE" ? "Suspend" : "Reactivate"}</button>}</div></td></tr>)}</tbody></table>{accounts.length === 0 && <p className="py-10 text-center text-sm text-[var(--muted)]">No accounts match those filters.</p>}</div>
      {resetTarget && <form onSubmit={resetAccountPassword} className="mt-8 max-w-xl border-t border-[var(--rule)] pt-5"><div className="flex items-start justify-between gap-4"><div><h3 className="text-lg font-bold">Set temporary password</h3><p className="text-sm text-[var(--muted)] mt-1">The person must set a new password when they next sign in.</p></div><button type="button" onClick={() => setResetTarget("")} aria-label="Cancel password reset" className="text-sm underline">Cancel</button></div><div className="flex flex-wrap gap-3 mt-4"><input aria-label="Temporary password" type="password" minLength={8} required value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} placeholder="At least 8 characters" className="h-11 border border-[var(--rule)] px-4"/><button disabled={busy} className="h-11 rounded-full bg-[var(--ink)] px-5 text-sm font-bold text-white disabled:opacity-50">Apply reset</button></div><p className="mt-2 text-xs text-[var(--muted)]">Include at least one letter and one number.</p></form>}
      <div className="flex justify-between mt-7"><span className="text-xs text-[var(--muted)]">Page {page}</span><div className="flex gap-3"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="text-sm underline disabled:opacity-40">Previous</button><button disabled={accounts.length < 20} onClick={() => setPage(page + 1)} className="text-sm underline disabled:opacity-40">Next</button></div></div>
    </section>}

    {tab === "moderators" && <section className="pt-8 max-w-3xl"><h2 className="text-2xl font-bold">Create a moderator account</h2><p className="mt-2 text-sm text-[var(--muted)]">Moderators are assigned to one provider and must change the temporary password at first sign-in.</p><form onSubmit={createModerator} className="grid sm:grid-cols-2 gap-5 mt-7"><AdminField label="Full name" value={moderatorName} onChange={setModeratorName} required/><AdminField label="Email address" type="email" value={moderatorEmail} onChange={setModeratorEmail} required/><label className="block text-sm font-semibold">Moderator role<select value={moderatorRole} onChange={(e) => { setModeratorRole(e.target.value); setProviderId(""); }} className="mt-2 h-12 w-full border border-[var(--rule)] bg-white px-4 font-normal"><option value="AIRLINE_MODERATOR">Airline moderator</option><option value="HOTEL_MODERATOR">Hotel moderator</option></select></label><label className="block text-sm font-semibold">Assigned {moderatorRole === "AIRLINE_MODERATOR" ? "airline" : "hotel"}<select required value={providerId} onChange={(e) => setProviderId(e.target.value)} className="mt-2 h-12 w-full border border-[var(--rule)] bg-white px-4 font-normal"><option value="">Choose a provider</option>{providers.map((provider) => { const id = provider._id || provider.id || ""; return <option key={id} value={id}>{provider.name || provider.title || id}{provider.iataCode ? ` · ${provider.iataCode}` : ""}</option>; })}</select></label><div className="sm:col-span-2"><AdminField label="Temporary password" type="password" value={tempPassword} onChange={setTempPassword} required minLength={8} hint="At least 8 characters, with a letter and a number."/></div><button disabled={busy || !providerId} className="h-12 w-fit rounded-full bg-[var(--ink)] px-7 text-sm font-bold text-white disabled:opacity-50">Create moderator</button></form></section>}

    {tab === "bookings" && <section className="pt-8"><h2 className="text-2xl font-bold">Platform bookings</h2><p className="mt-2 text-sm text-[var(--muted)]">Inspect hotel and flight reservation records.</p><div className="grid md:grid-cols-2 gap-10 mt-8">{([ ["Hotel bookings", bookings?.hotelBookings || [], bookings?.totals?.hotel], ["Flight bookings", bookings?.flightBookings || [], bookings?.totals?.flight] ] as [string, unknown[], number | undefined][]).map(([title, rows, count]) => <div key={title} className="border-t border-[var(--ink)] pt-4"><div className="flex justify-between"><h3 className="text-lg font-bold">{title}</h3><span className="text-sm text-[var(--muted)]">{count ?? rows.length} total</span></div><div className="mt-4 divide-y divide-[var(--rule)]">{rows.length ? rows.map((row, i) => <details key={i} className="py-3"><summary className="cursor-pointer text-sm font-semibold">{bookingLabel(row)}</summary><pre className="mt-3 max-h-64 overflow-auto bg-[var(--panel-gray)] p-3 text-xs whitespace-pre-wrap break-all">{JSON.stringify(row, null, 2)}</pre></details>) : <p className="py-5 text-sm text-[var(--muted)]">No records on this page.</p>}</div></div>)}</div></section>}

    {tab === "activity" && <section className="pt-8"><h2 className="text-2xl font-bold">Administrator audit log</h2><p className="mt-2 text-sm text-[var(--muted)]">Recent administrative actions recorded by the service.</p><div className="mt-6 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">{logs?.items?.map((item, i) => <div key={String(item._id || item.id || i)} className="grid md:grid-cols-[1fr_180px_180px] gap-2 py-4 text-sm"><div><strong className="font-semibold">{String(item.action || "Activity")}</strong><p className="mt-1 text-xs text-[var(--muted)]">{String(item.targetType || "")} · {String(item.targetId || "")}</p></div><span className="text-[var(--muted)]">{String(item.actorUserId || "Administrator")}</span><time className="text-[var(--muted)]">{dateLabel(String(item.createdAt || ""))}</time></div>)}{!logs?.items?.length && <p className="py-8 text-sm text-[var(--muted)]">No audit events available.</p>}</div><p className="mt-3 text-xs text-[var(--muted)]">{logs?.total ?? 0} events · showing latest 25</p></section>}
  </div></main>;
}

function AdminGate({ message }: { message: string }) { return <main className="flex-1 px-6 sm:px-12 lg:px-[60px] py-20"><div className="max-w-3xl mx-auto border-t border-[var(--ink)] pt-6"><p className="text-sm text-[var(--muted)] mb-4">Platform controls</p><h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.02em]">Administration</h1><p className="mt-5 text-[var(--muted)]">{message}</p><Link href="/login" className="inline-flex mt-8 h-12 items-center rounded-full bg-[var(--ink)] px-6 text-sm font-bold text-white">Sign in</Link></div></main>; }
function Status({ value }: { value: string }) { const tone = value === "ACTIVE" ? "text-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)]" : value === "SUSPENDED" ? "text-[var(--status-alert)] bg-[var(--status-alert-bg)]" : "text-[var(--muted)] bg-[var(--panel-gray)]"; return <span className={`inline-flex px-2.5 py-1 text-xs font-semibold ${tone}`}>{value.toLowerCase()}</span>; }
function AdminField({ label, value, onChange, type = "text", hint, ...rest }: { label: string; value: string; onChange: (value: string) => void; type?: string; hint?: string; required?: boolean; minLength?: number }) { return <label className="block text-sm font-semibold">{label}<input type={type} value={value} onChange={(e) => onChange(e.target.value)} {...rest} className="mt-2 h-12 w-full border border-[var(--rule)] px-4 font-normal outline-none focus:border-[var(--ink)]"/>{hint && <span className="mt-2 block text-xs font-normal text-[var(--muted)]">{hint}</span>}</label>; }
function bookingLabel(value: unknown) { if (!value || typeof value !== "object") return "Reservation"; const row = value as Record<string, unknown>; return `${String(row.bookingReference || row.reference || row._id || "Reservation")} · ${String(row.status || "status unavailable")}`; }
