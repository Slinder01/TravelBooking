"use client";

import { AirplaneIcon, BuildingsIcon } from "@/components/ui/icons";
import { PasswordField } from "@/components/ui/password-field";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import { MOD_ROLE_OPTIONS, type AdminProvider } from "@/lib/admin-api";
import { StatusBadge } from "./admin-shared";

export function AdminProvidersTab({
  airlines,
  hotels,
  busy,
  onToggleProvider,
}: {
  airlines: AdminProvider[];
  hotels: AdminProvider[];
  busy: boolean;
  onToggleProvider: (type: "airline" | "hotel", provider: AdminProvider) => void;
}) {
  return (
    <section className="grid lg:grid-cols-2 gap-8">
      <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
          <div className="flex items-center gap-2.5">
            <AirplaneIcon className="w-5 h-5 text-[var(--ink)]" />
            <h2 className="text-xl font-bold text-[var(--ink)]">Airlines</h2>
          </div>
          <span className="text-xs text-[var(--muted)] tabular-nums">
            {airlines.length} carriers
          </span>
        </div>
        <div className="divide-y divide-[var(--rule)]">
          {airlines.map((airline) => {
            const id = airline._id || airline.id || "";
            const active = airline.isActive !== false;
            return (
              <div key={id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[var(--ink)] flex items-center gap-2">
                    <span>{airline.name}</span>
                    {airline.iataCode && (
                      <span className="text-xs text-[var(--muted)]">{airline.iataCode}</span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    {airline.country || "Airline partner"}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge value={active ? "ACTIVE" : "SUSPENDED"} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleProvider("airline", airline)}
                    className="h-8 px-3.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    {active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
          <div className="flex items-center gap-2.5">
            <BuildingsIcon className="w-5 h-5 text-[var(--ink)]" />
            <h2 className="text-xl font-bold text-[var(--ink)]">Hotels</h2>
          </div>
          <span className="text-xs text-[var(--muted)] tabular-nums">
            {hotels.length} properties
          </span>
        </div>
        <div className="divide-y divide-[var(--rule)]">
          {hotels.map((hotel) => {
            const id = hotel._id || hotel.id || "";
            const active = hotel.isActive !== false;
            return (
              <div key={id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[var(--ink)] truncate">{hotel.name}</div>
                  <div className="text-xs text-[var(--muted)]">
                    {[hotel.city, hotel.country].filter(Boolean).join(", ") || "Hotel partner"}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge value={active ? "ACTIVE" : "SUSPENDED"} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleProvider("hotel", hotel)}
                    className="h-8 px-3.5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    {active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function AdminModeratorsTab({
  moderatorName,
  setModeratorName,
  moderatorEmail,
  setModeratorEmail,
  moderatorRole,
  setModeratorRole,
  providerId,
  setProviderId,
  tempPassword,
  setTempPassword,
  providerOptions,
  busy,
  onSubmit,
}: {
  moderatorName: string;
  setModeratorName: (v: string) => void;
  moderatorEmail: string;
  setModeratorEmail: (v: string) => void;
  moderatorRole: string;
  setModeratorRole: (v: string) => void;
  providerId: string;
  setProviderId: (v: string) => void;
  tempPassword: string;
  setTempPassword: (v: string) => void;
  providerOptions: VoyaSelectOption[];
  busy: boolean;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <section className="max-w-3xl border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-7 sm:p-9 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink)]">Create a moderator account</h2>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          Assign a moderator to one airline or hotel. They will be prompted to set a
          personal password on first sign-in.
        </p>
      </div>

      <form onSubmit={onSubmit} className="grid sm:grid-cols-2 gap-5">
        <label className="block text-sm font-semibold text-[var(--ink)]">
          Full name
          <input
            type="text"
            value={moderatorName}
            onChange={(e) => setModeratorName(e.target.value)}
            required
            placeholder="Hana Mostafa"
            className="mt-2 h-11 w-full border border-[var(--rule)] bg-white px-4 text-sm font-normal outline-none focus:border-[var(--ink)] rounded-none"
          />
        </label>

        <label className="block text-sm font-semibold text-[var(--ink)]">
          Email address
          <input
            type="email"
            value={moderatorEmail}
            onChange={(e) => setModeratorEmail(e.target.value)}
            required
            placeholder="partner@travelbooking.com"
            className="mt-2 h-11 w-full border border-[var(--rule)] bg-white px-4 text-sm font-normal outline-none focus:border-[var(--ink)] rounded-none"
          />
        </label>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-[var(--ink)]">Moderator role</span>
          <HotelSelectDropdown
            value={moderatorRole}
            options={MOD_ROLE_OPTIONS}
            ariaLabel="Moderator role"
            onChange={(next) => {
              setModeratorRole(next);
              setProviderId("");
            }}
          />
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-[var(--ink)]">
            Assigned {moderatorRole === "AIRLINE_MODERATOR" ? "airline" : "hotel"}
          </span>
          <HotelSelectDropdown
            value={providerId}
            options={providerOptions}
            ariaLabel="Assigned provider"
            onChange={setProviderId}
          />
        </div>

        <div className="sm:col-span-2">
          <PasswordField
            label="Temporary password"
            value={tempPassword}
            onChange={setTempPassword}
            required
            minLength={8}
            placeholder="Create temporary password"
            showChecklist
          />
        </div>

        <div className="sm:col-span-2 pt-2">
          <button
            type="submit"
            disabled={busy || !providerId}
            className="h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white px-7 text-sm font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {busy ? "Creating…" : "Create moderator"}
          </button>
        </div>
      </form>
    </section>
  );
}
