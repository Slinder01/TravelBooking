"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { DangerTriangleIcon } from "@/components/ui/icons";
import { EditorialConfirmDialog, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { fetchWithSession } from "@/lib/session-refresh";
import { cn } from "@/lib/utils";

type ModerationAction = "report" | "hide" | "delete";

export function ContentActions({
  type,
  id,
}: {
  type: "post" | "comment" | "review" | "itinerary";
  id: string;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [pendingAction, setPendingAction] = useState<ModerationAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user || !["REGISTERED_USER", "ADMINISTRATOR"].includes(user.role)) return null;
  if (done) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--panel-gray)] text-xs font-medium text-[var(--muted)]">
        {done}
      </span>
    );
  }

  async function submitAction(reason?: string) {
    if (!pendingAction || busy) return;
    const action = pendingAction;
    setBusy(true);
    setError(null);
    try {
      const url =
        action === "report"
          ? "/api/reports"
          : `/api/admin/content/${type}/${id}${action === "hide" ? "/hide" : ""}`;
      const response = await fetchWithSession(url, {
        method: action === "report" ? "POST" : action === "hide" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: action === "report" ? JSON.stringify({ type, targetId: id, reason }) : undefined,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || "Could not complete this request.");
      }

      const doneLabel =
        action === "report" ? "Report submitted" : action === "hide" ? "Hidden" : "Deleted";
      setDone(doneLabel);
      setPendingAction(null);
      toast.success(
        action === "report"
          ? `Thank you — your ${type} report was submitted.`
          : action === "hide"
            ? `${type[0].toUpperCase()}${type.slice(1)} hidden.`
            : `${type[0].toUpperCase()}${type.slice(1)} deleted.`
      );
      if (action !== "report") router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  const dialogConfig: Record<
    ModerationAction,
    {
      title: string;
      description: string;
      confirmLabel: string;
      busyLabel: string;
      tone: "danger" | "default";
    }
  > = {
    report: {
      title: `Report this ${type}`,
      description: `Let our moderation team know why this ${type} should be reviewed.`,
      confirmLabel: "Submit report",
      busyLabel: "Submitting…",
      tone: "default",
    },
    hide: {
      title: `Hide this ${type}`,
      description: `This ${type} will be hidden from public view while remaining in moderation records.`,
      confirmLabel: `Hide ${type}`,
      busyLabel: "Hiding…",
      tone: "danger",
    },
    delete: {
      title: `Delete this ${type}`,
      description: `This ${type} will be permanently removed. This action cannot be undone.`,
      confirmLabel: `Delete ${type}`,
      busyLabel: "Deleting…",
      tone: "danger",
    },
  };

  const activeCfg = pendingAction ? dialogConfig[pendingAction] : null;

  return (
    <>
      <span className="inline-flex items-center gap-3 text-xs text-[var(--muted)]">
        {user.role === "ADMINISTRATOR" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setPendingAction("hide");
              }}
              className={cn(
                "font-medium hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:opacity-45",
                TACTILE_BUTTON
              )}
            >
              Hide {type}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setPendingAction("delete");
              }}
              className={cn(
                "font-medium text-[var(--status-alert)]/85 hover:text-[var(--status-alert)] underline-offset-4 hover:underline cursor-pointer disabled:opacity-45",
                TACTILE_BUTTON
              )}
            >
              Delete {type}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError(null);
              setPendingAction("report");
            }}
            className={cn(
              "font-medium hover:text-[var(--ink)] underline-offset-4 hover:underline cursor-pointer disabled:opacity-45",
              TACTILE_BUTTON
            )}
          >
            Report {type}
          </button>
        )}
      </span>

      <EditorialConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={activeCfg?.title ?? ""}
        description={activeCfg?.description}
        icon={
          <DangerTriangleIcon
            className={cn(
              "w-5 h-5 shrink-0",
              activeCfg?.tone === "danger"
                ? "text-[var(--status-alert)]"
                : "text-[var(--terracotta)]"
            )}
          />
        }
        confirmLabel={activeCfg?.confirmLabel}
        busyLabel={activeCfg?.busyLabel}
        tone={activeCfg?.tone ?? "default"}
        busy={busy}
        error={error}
        reasonLabel={pendingAction === "report" ? "Reason for reporting" : undefined}
        reasonPlaceholder="Briefly describe the issue (spam, inaccurate details, inappropriate content)..."
        reasonRequired={pendingAction === "report"}
        onClose={() => {
          setPendingAction(null);
          setError(null);
        }}
        onConfirm={submitAction}
      />
    </>
  );
}
