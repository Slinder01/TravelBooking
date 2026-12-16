"use client";

import Link from "next/link";
import { m } from "motion/react";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  BedIcon,
  BuildingsIcon,
  CalendarIcon,
  CloseIcon,
  DangerCircleIcon,
} from "@/components/ui/icons";
import type { HotelItem } from "@/types/hotels";
import { STUDIO_TABS, type StudioTab } from "./hotel-moderator-shared";

export function HotelStudioHeader({
  currentUserRole,
  selectedHotelId,
  propertyOptions,
  onSelectHotel,
}: {
  currentUserRole?: string;
  selectedHotelId: string;
  propertyOptions: VoyaSelectOption[];
  onSelectHotel: (id: string) => void;
}) {
  return (
    <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--ink)] pb-8">
      <div className="space-y-3">
        <Link
          href="/hotels"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
        >
          <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Back to Hotels</span>
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[clamp(34px,4vw,56px)] font-bold leading-[1.02] tracking-[-0.025em] text-[var(--ink)]">
            Hospitality Studio<span className="text-[var(--terracotta)]">.</span>
          </h1>
          {currentUserRole === "ADMINISTRATOR" && (
            <span className="inline-flex items-center rounded-full border border-[var(--rule)] bg-[var(--panel-gray)] px-3 py-1 text-xs font-semibold text-[var(--ink)]">
              Administrator
            </span>
          )}
        </div>
        <p className="text-sm text-[var(--muted)] max-w-xl">
          Manage property profiles, room inventory, nightly availability, and guest reservations across your portfolio.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 w-full lg:w-auto">
        <div className="min-w-[280px]">
          <span className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
            Active Property
          </span>
          <HotelSelectDropdown
            ariaLabel="Select active property"
            value={selectedHotelId}
            options={propertyOptions}
            onChange={onSelectHotel}
          />
        </div>
        {selectedHotelId && (
          <Link
            href={`/hotels/${selectedHotelId}`}
            className="h-11 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-sm font-semibold text-[var(--ink)] inline-flex items-center justify-center gap-2 transition-colors shrink-0"
          >
            <span>View Listing</span>
            <ArrowUpRightIcon className="w-4 h-4" />
          </Link>
        )}
      </div>
    </header>
  );
}

export function HotelKpiStrip({
  roomsCount,
  selectedHotel,
  openDatesCount,
  blockedDatesCount,
  reservationsCount,
}: {
  roomsCount: number;
  selectedHotel: HotelItem | null;
  openDatesCount: number;
  blockedDatesCount: number;
  reservationsCount: number;
}) {
  return (
    <section
      aria-label="Property summary metrics"
      className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--rule)] divide-y lg:divide-y-0 divide-x divide-[var(--rule)] bg-white"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>Configured Rooms</span>
          <BedIcon className="w-4 h-4 text-[var(--ink)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {roomsCount}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)] truncate">
          {selectedHotel?.city ? `${selectedHotel.city}, ${selectedHotel.country ?? ""}` : "Active inventory"}
        </p>
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>Open Room-Nights</span>
          <CalendarIcon className="w-4 h-4 text-[var(--status-confirmed)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {openDatesCount}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">Bookable schedule entries</p>
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>Blocked / Full Nights</span>
          <DangerCircleIcon className="w-4 h-4 text-[var(--terracotta)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {blockedDatesCount}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">Maintenance or zero-availability</p>
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>Guest Reservations</span>
          <BuildingsIcon className="w-4 h-4 text-[var(--ink)]" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          {reservationsCount}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">Total bookings on record</p>
      </div>
    </section>
  );
}

export function HotelStudioErrorBanner({
  errorMsg,
  onDismiss,
}: {
  errorMsg: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-5 py-3.5 text-sm text-[var(--status-alert)] flex items-center justify-between gap-4"
    >
      <span>{errorMsg}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="p-1 hover:opacity-75 cursor-pointer"
      >
        <CloseIcon className="w-4 h-4" />
      </button>
    </div>
  );
}

export function HotelStudioTabs({
  activeTab,
  selectedHotelId,
  roomsCount,
  reservationsCount,
  reviewsCount,
  onSelectTab,
}: {
  activeTab: StudioTab;
  selectedHotelId: string;
  roomsCount: number;
  reservationsCount: number;
  reviewsCount?: number;
  onSelectTab: (tab: StudioTab) => void;
}) {
  return (
    <nav
      aria-label="Hospitality studio sections"
      className="flex flex-wrap items-center gap-6 sm:gap-9 border-b border-[var(--rule)]"
    >
      {STUDIO_TABS.map((tab) => {
        const disabled = !selectedHotelId && tab.id !== "profile";
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectTab(tab.id)}
            className={`relative pb-4 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              active ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            <span>{tab.label}</span>
            {tab.id === "rooms" && selectedHotelId && (
              <span className="ml-2 text-xs font-normal text-[var(--muted)] tabular-nums">
                ({roomsCount})
              </span>
            )}
            {tab.id === "reservations" && selectedHotelId && (
              <span className="ml-2 text-xs font-normal text-[var(--muted)] tabular-nums">
                ({reservationsCount})
              </span>
            )}
            {tab.id === "reviews" && selectedHotelId && typeof reviewsCount === "number" && (
              <span className="ml-2 text-xs font-normal text-[var(--muted)] tabular-nums">
                ({reviewsCount})
              </span>
            )}
            {active && (
              <m.span
                layoutId="hotelStudioTabIndicator"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink)]"
                transition={{ type: "spring", stiffness: 450, damping: 34 }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
