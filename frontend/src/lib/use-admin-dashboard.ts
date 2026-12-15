"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { VoyaSelectOption } from "@/components/hotels/hotel-search-popovers";
import {
  adminRequest,
  buildAccountsQuery,
  buildAnalyticsQuery,
  buildBookingsQuery,
  extractProviderList,
  getAnalyticsPresetRange,
  type AdminAccount,
  type AdminAnalyticsFilters,
  type AdminAnalyticsResponse,
  type AdminBookingsState,
  type AdminProvider,
  type AdminReportRow,
  type AdminTab,
} from "@/lib/admin-api";

export function useAdminDashboard(userRole?: string) {
  const [tab, setTab] = useState<AdminTab>("accounts");
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [totalAccounts, setTotalAccounts] = useState(0);
  const [unfilteredTotalAccounts, setUnfilteredTotalAccounts] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const [bookingTotals, setBookingTotals] = useState({ hotel: 0, flight: 0 });
  const [filters, setFilters] = useState({ type: "", status: "", from: "", to: "" });
  const [bookingsPage, setBookingsPage] = useState(1);
  const [bookings, setBookings] = useState<AdminBookingsState | null>(null);

  const [analyticsFilters, setAnalyticsFilters] = useState<AdminAnalyticsFilters>({
    from: "",
    to: "",
    providerType: "all",
  });
  const [analyticsPage, setAnalyticsPage] = useState(1);
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [reportsPage, setReportsPage] = useState(1);
  const [reports, setReports] = useState<{ total: number; items: AdminReportRow[] }>();
  const [logsPage, setLogsPage] = useState(1);
  const [logs, setLogs] = useState<{ items: Record<string, unknown>[]; total: number } | null>(null);

  const [airlines, setAirlines] = useState<AdminProvider[]>([]);
  const [hotels, setHotels] = useState<AdminProvider[]>([]);

  const [moderatorName, setModeratorName] = useState("");
  const [moderatorEmail, setModeratorEmail] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [moderatorRole, setModeratorRole] = useState("AIRLINE_MODERATOR");
  const [providerId, setProviderId] = useState("");

  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadProviders = useCallback(async () => {
    const [a, h] = await Promise.all([adminRequest("/api/airlines"), adminRequest("/api/hotels")]);
    setAirlines(extractProviderList<AdminProvider>(a));
    setHotels(extractProviderList<AdminProvider>(h));
  }, []);

  const loadAccounts = useCallback(async () => {
    const result = await adminRequest<{ items?: AdminAccount[]; total?: number }>(
      buildAccountsQuery(page, debouncedSearch, role, status)
    );
    const nextTotal = result.total || 0;
    setAccounts(result.items || []);
    setTotalAccounts(nextTotal);
    if (!debouncedSearch && !role && !status) {
      setUnfilteredTotalAccounts(nextTotal);
    }
  }, [page, debouncedSearch, role, status]);

  useEffect(() => {
    if (userRole !== "ADMINISTRATOR") return;
    let active = true;
    Promise.all([
      adminRequest("/api/airlines"),
      adminRequest("/api/hotels"),
      adminRequest<{ totals: { hotel: number; flight: number } }>("/api/admin/bookings?page=1&limit=10"),
      adminRequest<{ items: Record<string, unknown>[]; total: number }>("/api/admin/audit-logs?page=1&limit=10"),
      adminRequest<{ total?: number }>("/api/admin/accounts?page=1&limit=1"),
    ])
      .then(([a, h, b, l, acctCount]) => {
        if (!active) return;
        setAirlines(extractProviderList<AdminProvider>(a));
        setHotels(extractProviderList<AdminProvider>(h));
        setBookingTotals(b.totals);
        setLogs(l);
        if (typeof acctCount.total === "number") {
          setUnfilteredTotalAccounts(acctCount.total);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userRole]);

  useEffect(() => {
    if (userRole !== "ADMINISTRATOR") return;
    let active = true;

    async function loadTab() {
      if (tab === "accounts") {
        const res = await adminRequest<{ items?: AdminAccount[]; total?: number }>(
          buildAccountsQuery(page, debouncedSearch, role, status)
        );
        if (!active) return;
        const nextTotal = res.total || 0;
        setAccounts(res.items || []);
        setTotalAccounts(nextTotal);
        if (!debouncedSearch && !role && !status) {
          setUnfilteredTotalAccounts(nextTotal);
        }
        return;
      }
      if (tab === "bookings") {
        const res = await adminRequest<AdminBookingsState>(buildBookingsQuery(bookingsPage, filters));
        if (active) setBookings(res);
        return;
      }
      if (tab === "analytics") {
        setAnalyticsLoading(true);
        setError("");
        try {
          const effectiveFilters =
            analyticsFilters.from && analyticsFilters.to
              ? analyticsFilters
              : { ...analyticsFilters, ...getAnalyticsPresetRange(30) };
          const res = await adminRequest<AdminAnalyticsResponse>(
            buildAnalyticsQuery(analyticsPage, effectiveFilters)
          );
          if (active) {
            setAnalytics(res);
            if (!analyticsFilters.from || !analyticsFilters.to) {
              setAnalyticsFilters((prev) =>
                prev.from && prev.to
                  ? prev
                  : { ...prev, from: res.period.from, to: res.period.to }
              );
            }
          }
        } finally {
          if (active) setAnalyticsLoading(false);
        }
        return;
      }
      if (tab === "reports") {
        const res = await adminRequest<{ total: number; items: AdminReportRow[] }>(
          `/api/admin/reports?page=${reportsPage}`
        );
        if (active) setReports(res);
        return;
      }
      if (tab === "activity") {
        const res = await adminRequest<{ items: Record<string, unknown>[]; total: number }>(
          `/api/admin/audit-logs?page=${logsPage}&limit=10`
        );
        if (active) setLogs(res);
        return;
      }
      if (tab === "providers") {
        const [a, h] = await Promise.all([adminRequest("/api/airlines"), adminRequest("/api/hotels")]);
        if (!active) return;
        setAirlines(extractProviderList<AdminProvider>(a));
        setHotels(extractProviderList<AdminProvider>(h));
      }
    }

    loadTab().catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load records.");
    });

    return () => {
      active = false;
    };
  }, [
    tab,
    userRole,
    page,
    debouncedSearch,
    role,
    status,
    bookingsPage,
    filters,
    analyticsPage,
    analyticsFilters,
    logsPage,
    reportsPage,
  ]);

  async function runAction(fn: () => Promise<void>, done: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(done);
      toast.success(done);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  function handleSelectTab(next: AdminTab) {
    setTab(next);
    setError("");
    setNotice("");
  }

  function handleCreateModerator(event: FormEvent) {
    event.preventDefault();
    void runAction(async () => {
      await adminRequest("/api/admin/moderators", "POST", {
        name: moderatorName.trim(),
        email: moderatorEmail.trim(),
        temporaryPassword: tempPassword,
        role: moderatorRole,
        ...(moderatorRole === "AIRLINE_MODERATOR"
          ? { airlineId: providerId }
          : { hotelId: providerId }),
      });
      setModeratorName("");
      setModeratorEmail("");
      setTempPassword("");
      setProviderId("");
      adminRequest<{ total?: number }>("/api/admin/accounts?page=1&limit=1")
        .then((res) => {
          if (typeof res.total === "number") {
            setUnfilteredTotalAccounts(res.total);
          }
        })
        .catch(() => {});
    }, "Moderator account created. They will change the temporary password at first sign-in.");
  }

  function handleResetPasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (!resetTarget) return;
    void runAction(async () => {
      await adminRequest(`/api/admin/users/${resetTarget.id}/reset-password`, "POST", {
        temporaryPassword: resetPassword,
      });
      setResetTarget(null);
      setResetPassword("");
    }, `Temporary password set for ${resetTarget.name}.`);
  }

  const providerOptions: VoyaSelectOption[] = useMemo(() => {
    const providers = moderatorRole === "AIRLINE_MODERATOR" ? airlines : hotels;
    return [
      { value: "", label: `Choose ${moderatorRole === "AIRLINE_MODERATOR" ? "an airline" : "a hotel"}` },
      ...providers.map((p) => {
        const id = p._id || p.id || "";
        return {
          value: id,
          label: p.name || p.title || id,
          sublabel: p.iataCode ? `IATA ${p.iataCode}` : p.city || undefined,
        };
      }),
    ];
  }, [moderatorRole, airlines, hotels]);

  const kpis = useMemo(
    () => [
      { label: "Total Accounts", value: unfilteredTotalAccounts ?? totalAccounts },
      { label: "Flight Reservations", value: bookingTotals.flight },
      { label: "Hotel Reservations", value: bookingTotals.hotel },
      { label: "Audit Events", value: logs?.total ?? 0 },
    ],
    [unfilteredTotalAccounts, totalAccounts, bookingTotals.flight, bookingTotals.hotel, logs?.total]
  );

  return {
    tab, handleSelectTab, accounts, totalAccounts, page, setPage, search, setSearch,
    role, setRole, status, setStatus, airlines, hotels, moderatorName, setModeratorName,
    moderatorEmail, setModeratorEmail, tempPassword, setTempPassword, moderatorRole,
    setModeratorRole, providerId, setProviderId, providerOptions, filters, setFilters,
    bookings, setBookings, bookingsPage, setBookingsPage, analytics, analyticsLoading,
    analyticsFilters, setAnalyticsFilters, analyticsPage, setAnalyticsPage, reports,
    setReports, reportsPage, setReportsPage, logs, logsPage, setLogsPage, resetTarget,
    setResetTarget, resetPassword, setResetPassword, error, setError, notice,
    busy, kpis, runAction, loadAccounts, loadProviders, handleCreateModerator,
    handleResetPasswordSubmit,
  };
}
