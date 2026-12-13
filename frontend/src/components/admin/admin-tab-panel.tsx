"use client";

import { useState } from "react";
import { EditorialConfirmDialog } from "@/components/ui/micro-interactions";
import type { useAdminDashboard } from "@/lib/use-admin-dashboard";
import { adminRequest, type AdminReportRow } from "@/lib/admin-api";
import { AdminAccountsTab } from "./admin-accounts-tab";
import { AdminAnalyticsTab } from "./admin-analytics-tab";
import { AdminActivityTab, AdminReportsTab } from "./admin-audit-tab";
import { AdminBookingsTab } from "./admin-bookings-tab";
import { AdminModeratorsTab, AdminProvidersTab } from "./admin-providers-tab";

export function AdminActiveTabPanel({
  dashboard,
}: {
  dashboard: ReturnType<typeof useAdminDashboard>;
}) {
  const [pendingAction, setPendingAction] = useState<{
    reportId: string;
    type: string;
    action: "hide" | "delete";
  } | null>(null);

  const { tab } = dashboard;

  const executeReportResolution = async (
    reportId: string,
    action: "dismiss" | "hide" | "delete"
  ) => {
    await dashboard.runAction(async () => {
      await adminRequest(`/api/admin/reports/${reportId}`, "PATCH", { action });
      const result = await adminRequest<{ total: number; items: AdminReportRow[] }>(
        `/api/admin/reports?page=${dashboard.reportsPage}`
      );
      if (!result.items.length && dashboard.reportsPage > 1) {
        dashboard.setReportsPage(dashboard.reportsPage - 1);
      } else {
        dashboard.setReports(result);
      }
      setPendingAction(null);
    }, "Report resolved");
  };

  if (tab === "accounts") {
    return (
      <AdminAccountsTab
        accounts={dashboard.accounts}
        totalAccounts={dashboard.totalAccounts}
        page={dashboard.page}
        search={dashboard.search}
        role={dashboard.role}
        status={dashboard.status}
        busy={dashboard.busy}
        onSearchChange={(val) => {
          dashboard.setPage(1);
          dashboard.setSearch(val);
        }}
        onRoleChange={(val) => {
          dashboard.setPage(1);
          dashboard.setRole(val);
        }}
        onStatusChange={(val) => {
          dashboard.setPage(1);
          dashboard.setStatus(val);
        }}
        onPageChange={dashboard.setPage}
        onToggleAccountStatus={(account) => {
          const isSuspending = account.status === "ACTIVE";
          const verb = isSuspending ? "suspend" : "reactivate";
          void dashboard.runAction(
            async () => {
              await adminRequest(`/api/admin/accounts/${account.id}/${verb}`, "PATCH");
              await dashboard.loadAccounts();
            },
            isSuspending
              ? `${account.name} has been suspended.`
              : `${account.name} has been reactivated.`
          );
        }}
        onOpenResetModal={(account) => {
          dashboard.setResetTarget(account);
          dashboard.setResetPassword("");
        }}
      />
    );
  }

  if (tab === "providers") {
    return (
      <AdminProvidersTab
        airlines={dashboard.airlines}
        hotels={dashboard.hotels}
        busy={dashboard.busy}
        onToggleProvider={(type, provider) => {
          const id = provider._id || provider.id || "";
          if (!id) return;
          const isActive = provider.isActive !== false;
          const verb = isActive ? "deactivate" : "reactivate";
          void dashboard.runAction(
            async () => {
              await adminRequest(`/api/admin/providers/${type}/${id}/${verb}`, "PATCH");
              await dashboard.loadProviders();
            },
            `${provider.name || provider.title || "Provider"} ${isActive ? "deactivated" : "reactivated"}.`
          );
        }}
      />
    );
  }

  if (tab === "moderators") {
    return (
      <AdminModeratorsTab
        moderatorName={dashboard.moderatorName}
        setModeratorName={dashboard.setModeratorName}
        moderatorEmail={dashboard.moderatorEmail}
        setModeratorEmail={dashboard.setModeratorEmail}
        moderatorRole={dashboard.moderatorRole}
        setModeratorRole={dashboard.setModeratorRole}
        providerId={dashboard.providerId}
        setProviderId={dashboard.setProviderId}
        tempPassword={dashboard.tempPassword}
        setTempPassword={dashboard.setTempPassword}
        providerOptions={dashboard.providerOptions}
        busy={dashboard.busy}
        onSubmit={dashboard.handleCreateModerator}
      />
    );
  }

  if (tab === "bookings") {
    return (
      <AdminBookingsTab
        filters={dashboard.filters}
        bookings={dashboard.bookings}
        bookingsPage={dashboard.bookingsPage}
        onChangeFilter={(key, value) => {
          dashboard.setBookingsPage(1);
          dashboard.setBookings(null);
          dashboard.setError("");
          dashboard.setFilters((current) => ({ ...current, [key]: value }));
        }}
        onPageChange={dashboard.setBookingsPage}
      />
    );
  }

  if (tab === "analytics") {
    return (
      <AdminAnalyticsTab
        analytics={dashboard.analytics}
        loading={dashboard.analyticsLoading}
        filters={dashboard.analyticsFilters}
        onChangeFilters={(next) => {
          dashboard.setAnalyticsPage(1);
          dashboard.setError("");
          dashboard.setAnalyticsFilters(next);
        }}
        onPageChange={dashboard.setAnalyticsPage}
      />
    );
  }

  if (tab === "reports") {
    const isDeleteAction = pendingAction?.action === "delete";
    return (
      <>
        <AdminReportsTab
          reports={dashboard.reports}
          reportsPage={dashboard.reportsPage}
          busy={dashboard.busy}
          onResolveReport={(reportId, type, action) => {
            if (action === "dismiss") {
              void executeReportResolution(reportId, action);
              return;
            }
            setPendingAction({ reportId, type, action });
          }}
          onPageChange={dashboard.setReportsPage}
        />
        <EditorialConfirmDialog
          isOpen={pendingAction !== null}
          title={
            pendingAction
              ? `${isDeleteAction ? "Delete" : "Hide"} reported ${pendingAction.type}?`
              : ""
          }
          description={
            pendingAction
              ? isDeleteAction
                ? `This permanently deletes the reported ${pendingAction.type} and resolves the report. This action cannot be undone.`
                : `This hides the reported ${pendingAction.type} from public view and resolves the report.`
              : undefined
          }
          confirmLabel={isDeleteAction ? "Delete" : "Hide"}
          busyLabel={isDeleteAction ? "Deleting…" : "Hiding…"}
          tone="danger"
          busy={dashboard.busy}
          error={dashboard.error || null}
          onClose={() => setPendingAction(null)}
          onConfirm={async () => {
            if (!pendingAction) return;
            await executeReportResolution(pendingAction.reportId, pendingAction.action);
          }}
        />
      </>
    );
  }

  return (
    <AdminActivityTab
      logs={dashboard.logs}
      logsPage={dashboard.logsPage}
      onPageChange={dashboard.setLogsPage}
    />
  );
}
