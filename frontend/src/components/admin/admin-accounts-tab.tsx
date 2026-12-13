"use client";

import { AnimatePresence, m } from "motion/react";
import { CloseIcon, SearchIcon } from "@/components/ui/icons";
import { PasswordField } from "@/components/ui/password-field";
import { HotelSelectDropdown } from "@/components/hotels/hotel-search-popovers";
import { cn } from "@/lib/utils";
import {
  dateLabel,
  ROLE_FILTER_OPTIONS,
  roleName,
  STATUS_FILTER_OPTIONS,
  type AdminAccount,
} from "@/lib/admin-api";
import { StatusBadge } from "./admin-shared";

export function AdminAccountsTab({
  accounts,
  totalAccounts,
  page,
  search,
  role,
  status,
  busy,
  onSearchChange,
  onRoleChange,
  onStatusChange,
  onPageChange,
  onToggleAccountStatus,
  onOpenResetModal,
}: {
  accounts: AdminAccount[];
  totalAccounts: number;
  page: number;
  search: string;
  role: string;
  status: string;
  busy: boolean;
  onSearchChange: (val: string) => void;
  onRoleChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onPageChange: (nextPage: number) => void;
  onToggleAccountStatus: (account: AdminAccount) => void;
  onOpenResetModal: (account: AdminAccount) => void;
}) {
  return (
    <section className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink)]">Accounts</h2>
          <p className="mt-1 text-sm text-[var(--muted)] tabular-nums">
            {totalAccounts} {totalAccounts === 1 ? "account" : "accounts"} matching current filters
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto lg:min-w-[640px]">
          <label className="relative block">
            <span className="sr-only">Search accounts</span>
            <SearchIcon className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name or email..."
              className="w-full h-11 pl-10 pr-8 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white text-sm rounded-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </label>

          <HotelSelectDropdown
            value={role}
            options={ROLE_FILTER_OPTIONS}
            ariaLabel="Filter by role"
            onChange={onRoleChange}
          />

          <HotelSelectDropdown
            value={status}
            options={STATUS_FILTER_OPTIONS}
            ariaLabel="Filter by status"
            onChange={onStatusChange}
          />
        </div>
      </div>

      <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--rule)] bg-[var(--panel-gray)]/40 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              <th className="py-3.5 px-5">Account</th>
              <th className="py-3.5 px-4">Role</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Joined</th>
              <th className="py-3.5 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rule)]">
            {accounts.map((account) => {
              const canManage =
                account.role !== "ADMINISTRATOR" && account.status !== "DEACTIVATED";
              return (
                <tr key={account.id} className="hover:bg-[var(--panel-gray)]/25 transition-colors">
                  <td className="py-4 px-5">
                    <strong className="block font-semibold text-[var(--ink)]">{account.name}</strong>
                    <span className="text-xs text-[var(--muted)]">{account.email}</span>
                  </td>
                  <td className="py-4 px-4 text-[var(--ink)]">{roleName(account.role)}</td>
                  <td className="py-4 px-4">
                    <StatusBadge value={account.status} />
                  </td>
                  <td className="py-4 px-4 tabular-nums text-[var(--muted)]">
                    {dateLabel(account.registeredAt)}
                  </td>
                  <td className="py-4 px-5 text-right">
                    {canManage ? (
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenResetModal(account)}
                          className="text-xs font-semibold text-[var(--ink)] underline underline-offset-4 hover:opacity-75 cursor-pointer"
                        >
                          Reset password
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onToggleAccountStatus(account)}
                          className={cn(
                            "h-8 px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-45",
                            account.status === "ACTIVE"
                              ? "border-[var(--status-alert)] text-[var(--status-alert)] hover:bg-[var(--status-alert-bg)]"
                              : "border-[var(--status-confirmed)] text-[var(--status-confirmed)] hover:bg-[var(--status-confirmed-bg)]"
                          )}
                        >
                          {account.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--muted)]">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {accounts.length === 0 && (
          <p className="py-12 text-center text-sm text-[var(--muted)]">
            No accounts match those filters.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between text-sm tabular-nums">
        <span className="text-xs text-[var(--muted)]">
          Page {page} of {Math.max(1, Math.ceil(totalAccounts / 10))}
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page * 10 >= totalAccounts}
            onClick={() => onPageChange(page + 1)}
            className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}

export function ResetPasswordModal({
  resetTarget,
  resetPassword,
  busy,
  onPasswordChange,
  onClose,
  onSubmit,
}: {
  resetTarget: AdminAccount | null;
  resetPassword: string;
  busy: boolean;
  onPasswordChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <AnimatePresence>
      {resetTarget && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <m.form
            onSubmit={onSubmit}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[var(--ink)] rounded-none rounded-br-[25px] p-7 space-y-5 shadow-[0_24px_60px_rgba(32,33,33,0.2)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[var(--ink)]">Set temporary password</h3>
                <p className="text-xs text-[var(--muted)] mt-1">
                  For <strong>{resetTarget.name}</strong> ({resetTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <PasswordField
              label="Temporary password"
              value={resetPassword}
              onChange={onPasswordChange}
              required
              minLength={8}
              placeholder="Create temporary password"
              showChecklist
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-sm font-semibold text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-10 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold cursor-pointer disabled:opacity-45"
              >
                {busy ? "Applying…" : "Apply reset"}
              </button>
            </div>
          </m.form>
        </m.div>
      )}
    </AnimatePresence>
  );
}
