import type { Metadata } from "next";
import Link from "next/link";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import {
  AirplaneIcon,
  ArrowUpRightIcon,
  BuildingsIcon,
  CompassIcon,
  NotebookIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Page Not Found — Voya",
  description: "The requested Voya page could not be found.",
};

const QUICK_ROUTES = [
  {
    href: "/flights",
    label: "Flights",
    description: "Search direct flights across global hubs",
    icon: AirplaneIcon,
  },
  {
    href: "/hotels",
    label: "Hotels",
    description: "Explore curated properties and rooms",
    icon: BuildingsIcon,
  },
  {
    href: "/itineraries",
    label: "Itineraries",
    description: "Build or browse multi-day travel plans",
    icon: CompassIcon,
  },
  {
    href: "/journal",
    label: "Journal",
    description: "Read stories from the Voya community",
    icon: NotebookIcon,
  },
] as const;

export default function NotFound() {
  return (
    <div className="min-h-screen w-full min-w-0 bg-white flex flex-col antialiased selection:bg-[var(--terracotta)] selection:text-white">
      <header className="w-full border-b border-[var(--rule)] bg-white">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] h-20 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center">
            <VoyaWordmark size="header" className="text-[var(--ink)] block" />
          </Link>
          <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-7 text-sm font-medium text-[var(--muted)]">
            <Link href="/flights" className="hover:text-[var(--ink)] transition-colors">
              Flights
            </Link>
            <Link href="/hotels" className="hover:text-[var(--ink)] transition-colors">
              Hotels
            </Link>
            <Link href="/itineraries" className="hover:text-[var(--ink)] transition-colors">
              Itineraries
            </Link>
            <Link href="/journal" className="hover:text-[var(--ink)] transition-colors">
              Journal
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 sm:px-12 lg:px-[60px] py-16 sm:py-24">
        <section className="w-full max-w-4xl space-y-12">
          <div className="border-b border-[var(--ink)] pb-10 flex flex-col md:flex-row md:items-end justify-between gap-8">
            <div className="space-y-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--terracotta)]">
                Error 404 · Route Not Found
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-[-0.03em] leading-[1.03] text-[var(--ink)]">
                This destination isn&apos;t on our map.
              </h1>
              <p className="text-sm sm:text-base text-[var(--muted)] max-w-xl leading-relaxed">
                The link may have moved, expired, or been mistyped. Return to the home page or pick a starting point below.
              </p>
            </div>

            <div className="shrink-0">
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-full bg-[var(--ink)] text-white text-sm font-semibold hover:bg-[var(--ink-hover)] transition-[transform,background-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
              >
                <span>Back to Voya</span>
                <ArrowUpRightIcon className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--rule)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--rule)] bg-white">
            {QUICK_ROUTES.map((route) => {
              const Icon = route.icon;
              return (
                <Link
                  key={route.href}
                  href={route.href}
                  className="group p-6 flex flex-col justify-between gap-6 hover:bg-[var(--panel-gray)]/50 transition-colors"
                >
                  <div className="flex items-center justify-between text-[var(--ink)]">
                    <Icon className="w-5 h-5" />
                    <ArrowUpRightIcon className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--ink)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-base font-bold text-[var(--ink)]">{route.label}</div>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">
                      {route.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--rule)] py-6 px-6 sm:px-12 lg:px-[60px]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--muted)]">
          <span>Voya Travel Platform</span>
          <Link href="/" className="hover:text-[var(--ink)] transition-colors">
            voya.travel
          </Link>
        </div>
      </footer>
    </div>
  );
}
