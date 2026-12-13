"use client";

import { PageTransition } from "@/components/ui/page-transition";
import { useAuth } from "@/components/providers/auth-provider";
import { ResetPasswordModal } from "@/components/admin/admin-accounts-tab";
import {
  AdminDashboardHeader,
  AdminGate,
  AdminLoadingSkeleton,
} from "@/components/admin/admin-shared";
import { AdminActiveTabPanel } from "@/components/admin/admin-tab-panel";
import { useAdminDashboard } from "@/lib/use-admin-dashboard";

const SKELETON_CARDS = ["kpi-1", "kpi-2", "kpi-3", "kpi-4"];

export default function AdminPage() {
  const { user, isLoading } = useAuth();
  const dashboard = useAdminDashboard(user?.role);

  if (isLoading) {
    return <AdminLoadingSkeleton cardIds={SKELETON_CARDS} />;
  }

  if (!user) {
    return (
      <AdminGate message="Sign in with an administrator account to open platform controls." />
    );
  }

  if (user.role !== "ADMINISTRATOR") {
    return (
      <AdminGate message="This workspace is restricted to administrators. Your account does not have access." />
    );
  }

  return (
    <PageTransition>
      <main className="flex-1 bg-white px-4 sm:px-12 lg:px-[60px] py-10 sm:py-16">
        <div className="max-w-[1440px] mx-auto space-y-8">
          <AdminDashboardHeader
            kpis={dashboard.kpis}
            tab={dashboard.tab}
            error={dashboard.error}
            notice={dashboard.notice}
            onSelectTab={dashboard.handleSelectTab}
          />
          <AdminActiveTabPanel dashboard={dashboard} />
        </div>
      </main>

      <ResetPasswordModal
        resetTarget={dashboard.resetTarget}
        resetPassword={dashboard.resetPassword}
        busy={dashboard.busy}
        onPasswordChange={dashboard.setResetPassword}
        onClose={() => dashboard.setResetTarget(null)}
        onSubmit={dashboard.handleResetPasswordSubmit}
      />
    </PageTransition>
  );
}
