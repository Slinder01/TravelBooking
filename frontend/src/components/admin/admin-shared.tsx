"use client";

import Link from "next/link";
import { m } from "motion/react";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import { PageTransition } from "@/components/ui/page-transition";
import { ADMIN_TABS, type AdminTab } from "@/lib/admin-api";
import { cn } from "@/lib/utils";

export function AdminGate({ message }: { message: string }) {
  return (
    <PageTransition>
      <main className="flex-1 px-4 sm:px-12 lg:px-[60px] py-16 sm:py-24">
        <div className="max-w-2xl mx-auto border border-[var(--rule)] bg-white p-8 sm:p-12 rounded-none rounded-br-[30px]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Platform Oversight
          </p>
          <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)]">
            Administration
          </h1>
          <p className="mt-4 text-sm text-[var(--muted)] leading-relaxed">{message}</p>
          <Link
            href="/login?returnTo=/admin"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[var(--ink)] hover:bg-[#303131] px-7 text-sm font-bold text-white transition-colors"
          >
            <span>Sign in</span>
            <ArrowUpRightIcon className="w-4 h-4 text-white" />
          </Link>
        </div>
      </main>
    </PageTransition>
  );
}

export function StatusBadge({ value }: { value: string }) {
  const upper = value.toUpperCase();
  let tone = "text-[var(--muted)] bg-[var(--panel-gray)]";
  if (upper === "ACTIVE" || upper === "CONFIRMED" || upper === "COMPLETED") {
    tone = "text-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)]";
  } else if (upper === "SUSPENDED" || upper === "CANCELLED" || upper === "EXPIRED") {
    tone = "text-[var(--status-alert)] bg-[var(--status-alert-bg)]";
  } else if (upper === "HELD" || upper === "PENDING_PAYMENT") {
    tone = "text-[var(--status-hold)] bg-[var(--status-hold-bg)]";
  }
  return (
    <span className={cn("inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold", tone)}>
      {upper.replace("_", " ").toLowerCase()}
    </span>
  );
}

export function AdminLoadingSkeleton({ cardIds }: { cardIds: string[] }) {
  return (
    <main className="flex-1 px-4 sm:px-12 lg:px-[60px] py-12">
      <div className="max-w-[1440px] mx-auto space-y-8 animate-pulse">
        <div className="h-16 w-80 bg-[var(--panel-gray)]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {cardIds.map((cardId) => (
            <div key={cardId} className="h-24 bg-[var(--panel-gray)]" />
          ))}
        </div>
        <div className="h-80 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
      </div>
    </main>
  );
}

export function AdminDashboardHeader({
  kpis,
  tab,
  error,
  notice,
  onSelectTab,
}: {
  kpis: { label: string; value: number }[];
  tab: AdminTab;
  error: string;
  notice: string;
  onSelectTab: (next: AdminTab) => void;
}) {
  return (
    <>
      <header className="flex flex-wrap justify-between items-end gap-6 border-b border-[var(--ink)] pb-8">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Platform Oversight
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)] leading-none">
            Administration
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Manage user access, travel providers, reservations, and platform activity.
          </p>
        </div>
        <Link
          href="/account"
          className="h-10 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
        >
          <span>Administrator profile</span>
          <ArrowUpRightIcon className="w-3.5 h-3.5" />
        </Link>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--rule)] bg-white divide-y lg:divide-y-0 lg:divide-x divide-[var(--rule)]">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="p-5 sm:p-6">
            <p className="text-xs font-medium text-[var(--muted)]">{kpi.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
              {kpi.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      <nav
        className="flex flex-wrap gap-x-8 gap-y-2 border-b border-[var(--rule)]"
        aria-label="Administration sections"
      >
        {ADMIN_TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={cn(
                "relative py-4 text-sm font-semibold transition-colors cursor-pointer",
                active ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              {item.label}
              {active && (
                <m.span
                  layoutId="adminTabLine"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink)]"
                  transition={{ type: "spring", stiffness: 450, damping: 34 }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {(error || notice) && (
        <p
          role={error ? "alert" : "status"}
          className={cn(
            "border px-4 py-3 text-sm",
            error
              ? "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]"
              : "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"
          )}
        >
          {error || notice}
        </p>
      )}
    </>
  );
}
