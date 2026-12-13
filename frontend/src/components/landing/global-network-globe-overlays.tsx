"use client";

import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import {
  AirplaneIcon,
  ArrowUpRightIcon,
  BuildingsIcon,
  ClockIcon,
  MapPinIcon,
} from "@/components/ui/icons";
import {
  SUPPORTED_GATEWAYS,
  type SupportedGateway,
} from "@/lib/world-coastlines";

export function GatewayDossierCard({
  activeGateway,
  localTime,
  connectedCities,
  onSelectGateway,
}: {
  activeGateway: SupportedGateway;
  localTime: string;
  connectedCities: SupportedGateway[];
  onSelectGateway: (code: string) => void;
}) {
  return (
    <div className="lg:col-span-5 xl:col-span-4">
      <div className="bg-white border border-[var(--rule)] rounded-none rounded-br-[28px] shadow-[0_24px_60px_-28px_rgba(9,15,19,0.14)] p-6 sm:p-7">
        <AnimatePresence mode="wait">
          <m.div
            key={activeGateway.iataCode}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="space-y-5"
          >
            {activeGateway.imageUrl && (
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-none rounded-br-[18px] bg-[#F2F6FA] border border-[var(--rule)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeGateway.imageUrl}
                  alt={`${activeGateway.city}, ${activeGateway.country}`}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <MapPinIcon className="w-3.5 h-3.5 text-[var(--terracotta)] shrink-0" />
                  <span className="truncate">
                    {activeGateway.country} · {activeGateway.region}
                  </span>
                </span>
                {localTime && (
                  <span className="inline-flex items-center gap-1 tabular-nums text-[var(--ink)] font-medium shrink-0">
                    <ClockIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                    {localTime}
                  </span>
                )}
              </div>

              <div className="flex items-baseline justify-between gap-3 pt-0.5">
                <h3 className="text-3xl font-bold tracking-[-0.025em] leading-none text-[var(--ink)]">
                  {activeGateway.city}
                </h3>
                <span className="text-sm font-bold tracking-wider tabular-nums text-[var(--terracotta)]">
                  {activeGateway.iataCode}
                </span>
              </div>

              <p className="text-xs text-[var(--muted)] truncate">
                {activeGateway.airportName}
              </p>
            </div>

            {connectedCities.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-[var(--rule)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Direct Corridors
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {connectedCities.map((dest) => (
                    <button
                      key={dest.iataCode}
                      type="button"
                      onClick={() => onSelectGateway(dest.iataCode)}
                      className="px-2.5 py-1 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] bg-[#F7F9FB] hover:bg-white text-xs text-[var(--ink)] transition-colors cursor-pointer tabular-nums"
                    >
                      {dest.city} ({dest.iataCode})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link
                href={`/flights?destination=${activeGateway.iataCode}`}
                transitionTypes={["nav-forward"]}
                className="flex-1 min-w-[165px] h-11 px-5 rounded-full bg-[var(--ink)] hover:bg-[var(--midnight)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-[transform,background-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] group whitespace-nowrap"
              >
                <AirplaneIcon className="w-4 h-4 shrink-0" />
                <span>Flights to {activeGateway.city}</span>
                <ArrowUpRightIcon className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>

              <Link
                href={
                  activeGateway.hasCuratedStays
                    ? `/hotels?city=${encodeURIComponent(activeGateway.city)}`
                    : "/hotels"
                }
                transitionTypes={["nav-forward"]}
                className="h-11 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-[transform,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] whitespace-nowrap"
              >
                <BuildingsIcon className="w-4 h-4 shrink-0" />
                <span>{activeGateway.hasCuratedStays ? "Stays" : "All Stays"}</span>
              </Link>
            </div>
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function GatewayTabRail({
  activeCode,
  onSelectGateway,
}: {
  activeCode: string;
  onSelectGateway: (code: string) => void;
}) {
  return (
    <div className="flex justify-center">
      <div
        role="tablist"
        aria-label="Supported destinations"
        className="inline-flex flex-wrap items-center justify-center gap-1 p-1.5 rounded-full bg-white/95 border border-[var(--rule)] shadow-[0_12px_32px_-16px_rgba(9,15,19,0.12)] max-w-full"
      >
        {SUPPORTED_GATEWAYS.map((gw) => {
          const selected = gw.iataCode === activeCode;
          return (
            <button
              key={gw.iataCode}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelectGateway(gw.iataCode)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold tracking-wide transition-[transform,color,background-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                selected
                  ? "bg-[var(--ink)] text-white shadow-[0_6px_16px_-6px_rgba(9,15,19,0.35)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)] hover:bg-white/80"
              }`}
            >
              <span className="font-bold tabular-nums">{gw.iataCode}</span>
              <span
                className={`hidden sm:inline font-normal ${
                  selected ? "text-white/80" : "text-[var(--muted)]"
                }`}
              >
                {gw.city}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
