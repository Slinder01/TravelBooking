"use client";

import {
  dateLabel,
  humanizeAction,
  type AdminReportRow,
} from "@/lib/admin-api";

export function AdminReportsTab({
  reports,
  reportsPage,
  busy,
  onResolveReport,
  onPageChange,
}: {
  reports?: { total: number; items: AdminReportRow[] };
  reportsPage: number;
  busy: boolean;
  onResolveReport: (reportId: string, type: string, action: "dismiss" | "hide" | "delete") => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Open reports</h2>
      {reports?.total === 0 && <p>No reports need review.</p>}
      {reports?.items.map((row) => (
        <article key={row._id} className="space-y-3 border-b border-[var(--rule)] py-5">
          <h3 className="font-semibold capitalize">{row.type}</h3>
          <blockquote className="max-h-52 overflow-auto whitespace-pre-line break-words">
            {row.preview}
          </blockquote>
          <p className="break-words text-sm">Reason for reporting · {row.reason}</p>
          <div className="flex flex-wrap gap-3">
            {(["dismiss", "hide", "delete"] as const).map((action) => (
              <button
                key={action}
                type="button"
                disabled={busy}
                className="rounded-full border px-4 py-2 text-sm capitalize"
                onClick={() => onResolveReport(row._id, row.type, action)}
              >
                {action === "dismiss" ? "Dismiss report" : `${action} ${row.type}`}
              </button>
            ))}
          </div>
        </article>
      ))}
      <div className="flex gap-4 text-sm">
        <button
          type="button"
          disabled={reportsPage === 1}
          onClick={() => onPageChange(reportsPage - 1)}
        >
          Previous
        </button>
        <span>Page {reportsPage}</span>
        <button
          type="button"
          disabled={reportsPage * 10 >= (reports?.total ?? 0)}
          onClick={() => onPageChange(reportsPage + 1)}
        >
          Next
        </button>
      </div>
    </section>
  );
}

function formatActorLabel(actor: unknown): string {
  if (!actor) return "Administrator";
  if (typeof actor === "string") {
    const trimmed = actor.trim();
    return trimmed ? `Admin #${trimmed.slice(-6).toUpperCase()}` : "Administrator";
  }
  if (typeof actor === "object") {
    const record = actor as {
      _id?: unknown;
      id?: unknown;
      name?: unknown;
      email?: unknown;
    };
    if (typeof record.name === "string" && record.name.trim()) {
      return record.name.trim();
    }
    if (typeof record.email === "string" && record.email.trim()) {
      return record.email.trim();
    }
    const rawId = record._id ?? record.id;
    if (rawId !== undefined && rawId !== null && typeof rawId !== "object") {
      const idStr = String(rawId).trim();
      if (idStr) return `Admin #${idStr.slice(-6).toUpperCase()}`;
    }
    return "Administrator";
  }
  return `Admin #${String(actor).slice(-6).toUpperCase()}`;
}

export function AdminActivityTab({
  logs,
  logsPage,
  onPageChange,
}: {
  logs: { items: Record<string, unknown>[]; total: number } | null;
  logsPage: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink)]">Audit log</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Chronological record of administrative changes across the platform.
        </p>
      </div>

      <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] divide-y divide-[var(--rule)]">
        {(logs?.items ?? []).map((item) => {
          const itemKey = String(
            item._id ||
              item.id ||
              `${item.action || "evt"}-${item.targetId || ""}-${item.createdAt || ""}`
          );
          return (
            <div
              key={itemKey}
              className="p-5 grid md:grid-cols-[1fr_180px_140px] gap-2 items-center text-sm"
            >
              <div>
                <strong className="font-semibold text-[var(--ink)]">
                  {humanizeAction(String(item.action || ""))}
                </strong>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {humanizeAction(String(item.targetType || "Record"))}
                  {item.targetId ? ` · #${String(item.targetId).slice(-6).toUpperCase()}` : ""}
                </p>
              </div>
              <span className="text-xs text-[var(--muted)]">
                {formatActorLabel(item.actorUserId)}
              </span>
              <time className="text-xs text-[var(--muted)] md:text-right tabular-nums">
                {dateLabel(String(item.createdAt || ""))}
              </time>
            </div>
          );
        })}
        {!logs?.items?.length && (
          <p className="py-10 text-center text-sm text-[var(--muted)]">
            No audit events recorded yet.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
        <span>
          Page {logsPage} · {logs?.total ?? 0} total events
        </span>
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={logsPage <= 1}
            onClick={() => onPageChange(Math.max(1, logsPage - 1))}
            className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] font-semibold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={logsPage * 10 >= (logs?.total ?? 0)}
            onClick={() => onPageChange(logsPage + 1)}
            className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] font-semibold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
