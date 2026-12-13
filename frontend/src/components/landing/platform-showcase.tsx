"use client";

import Link from "next/link";
import {
  AirplaneIcon,
  ArrowUpRightIcon,
  BuildingsIcon,
  CompassIcon,
  NotebookIcon,
} from "@/components/ui/icons";

const PLATFORM_VERTICALS = [
  {
    href: "/flights",
    title: "Flights",
    description:
      "Search one-way and round-trip departures across nine global gateways with cabin comparison, live currency conversion, and instant e-tickets.",
    cta: "Search flights",
    Icon: AirplaneIcon,
  },
  {
    href: "/hotels",
    title: "Curated Stays",
    description:
      "Browse verified hotels and boutique residences with date-checked room inventory, clear cancellation tiers, and verified guest reviews.",
    cta: "Explore stays",
    Icon: BuildingsIcon,
  },
  {
    href: "/itineraries",
    title: "Trip Itineraries",
    description:
      "Organize every day by city, track multi-currency trip budgets, pull matching flights and stays, and adapt shared routes from travelers.",
    cta: "Plan a trip",
    Icon: CompassIcon,
  },
  {
    href: "/journal",
    title: "Travel Journal",
    description:
      "Read destination dispatches, route photography, and neighborhood notes written by the Voya community—or publish your own.",
    cta: "Read journal",
    Icon: NotebookIcon,
  },
];

export function PlatformShowcase() {
  return (
    <section
      id="platform"
      aria-label="Voya platform capabilities"
      className="w-full bg-white py-20 sm:py-28 px-4 sm:px-12 lg:px-[60px] border-b border-[var(--rule)]"
    >
      <div className="max-w-[1440px] mx-auto space-y-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-end">
          <div className="lg:col-span-7">
            <h2 className="text-[clamp(36px,4.4vw,60px)] font-bold leading-[0.96] tracking-[-0.03em] text-[var(--ink)]">
              Every chapter of the trip, under one roof
              <span className="text-[var(--terracotta)]">.</span>
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-[16px] sm:text-[18px] leading-[1.4] text-[var(--muted)] max-w-lg lg:ml-auto">
              Book your flight, reserve a verified stay, map out your days and budget, and share the journey—all synced in one unified workspace.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          {PLATFORM_VERTICALS.map(({ href, title, description, cta, Icon }) => (
            <Link
              key={href}
              href={href}
              transitionTypes={["nav-forward"]}
              className="group border border-[var(--rule)] hover:border-[var(--ink)] border-t-2 border-t-[var(--ink)] bg-white rounded-none rounded-br-[28px] p-7 flex flex-col justify-between gap-8 transition-[transform,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.985]"
            >
              <div className="space-y-5">
                <span className="w-11 h-11 rounded-none rounded-br-[14px] border border-[var(--rule)] group-hover:border-[var(--ink)] bg-[var(--panel-gray)]/50 flex items-center justify-center text-[var(--ink)] transition-colors">
                  <Icon className="w-5 h-5" />
                </span>

                <div className="space-y-2.5">
                  <h3 className="text-2xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">
                    {description}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink)] pt-4 border-t border-[var(--rule)]">
                <span>{cta}</span>
                <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
