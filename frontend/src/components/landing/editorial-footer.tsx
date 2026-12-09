"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLenis } from "lenis/react";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import { ArrowUpIcon } from "@/components/ui/icons";

export function EditorialFooter() {
  const lenis = useLenis();
  const router = useRouter();

  const scrollToTop = () => {
    if (lenis) {
      lenis.scrollTo(0, { duration: 1.2 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleNavClick = (hash: string) => {
    if (typeof window !== "undefined" && window.location.pathname === "/") {
      if (lenis) {
        lenis.scrollTo(hash, { offset: -80, duration: 1.0 });
      } else {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView();
      }
    } else {
      router.push("/" + hash);
    }
  };

  return (
    <footer className="w-full bg-[var(--ink)] text-[var(--muted)] pt-16 sm:pt-20 pb-12 px-6 sm:px-12 lg:px-[60px] border-t border-white/10">
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 pb-14 border-b border-white/10">
        {/* 1. Brand & Editorial Positioning */}
        <div className="lg:col-span-4 flex flex-col justify-between pr-0 lg:pr-6">
          <div>
            <Link
              href="/"
              onClick={(e) => {
                if (typeof window !== "undefined" && window.location.pathname === "/") {
                  e.preventDefault();
                  scrollToTop();
                }
              }}
              className="inline-block group focus-visible:outline-2 focus-visible:outline-white"
              aria-label="Voya — Return to top"
            >
              <VoyaWordmark size="footer" className="text-white group-hover:text-white/90 transition-opacity" />
            </Link>

            <p className="text-[15px] leading-relaxed text-[var(--muted)] mt-5 max-w-sm">
              Unified travel planning and flight booking across premier global routes. Direct intercontinental connections, verified carrier inventory, and guaranteed seat holds.
            </p>
          </div>
        </div>

        {/* 2. Navigation: Flights & Routes */}
        <div className="lg:col-span-3 lg:col-start-6">
          <h5 className="text-[18px] font-bold leading-none text-white mb-5">
            Flights
          </h5>
          <ul className="space-y-3 text-[14px]">
            <li>
              <Link
                href="/flights"
                className="text-[var(--muted)] hover:text-white transition-colors duration-300"
              >
                Search Flights
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={() => handleNavClick("#assurance")}
                className="text-left text-[var(--muted)] hover:text-white transition-colors duration-300 cursor-pointer"
              >
                Seat Hold Guarantees
              </button>
            </li>
          </ul>
        </div>

        {/* 3. Official Reference Destinations (Section 5.1 Dataset) */}
        <div className="lg:col-span-2">
          <h5 className="text-[18px] font-bold leading-none text-white mb-5">
            Destinations
          </h5>
          <ul className="space-y-3 text-[14px]">
            <li>
              <Link
                href="/flights?destination=DXB"
                className="inline-flex items-center justify-between w-full text-[var(--muted)] hover:text-white transition-colors duration-300 group"
              >
                <span>Dubai</span>
                <span className="font-bold text-xs text-white/40 group-hover:text-[var(--terracotta)] transition-colors tabular-nums">
                  DXB
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/flights?destination=CAI"
                className="inline-flex items-center justify-between w-full text-[var(--muted)] hover:text-white transition-colors duration-300 group"
              >
                <span>Cairo</span>
                <span className="font-bold text-xs text-white/40 group-hover:text-[var(--terracotta)] transition-colors tabular-nums">
                  CAI
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/flights?destination=LHR"
                className="inline-flex items-center justify-between w-full text-[var(--muted)] hover:text-white transition-colors duration-300 group"
              >
                <span>London</span>
                <span className="font-bold text-xs text-white/40 group-hover:text-[var(--terracotta)] transition-colors tabular-nums">
                  LHR
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/flights?destination=JFK"
                className="inline-flex items-center justify-between w-full text-[var(--muted)] hover:text-white transition-colors duration-300 group"
              >
                <span>New York</span>
                <span className="font-bold text-xs text-white/40 group-hover:text-[var(--terracotta)] transition-colors tabular-nums">
                  JFK
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/flights?destination=HND"
                className="inline-flex items-center justify-between w-full text-[var(--muted)] hover:text-white transition-colors duration-300 group"
              >
                <span>Tokyo</span>
                <span className="font-bold text-xs text-white/40 group-hover:text-[var(--terracotta)] transition-colors tabular-nums">
                  HND
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/flights?destination=CDG"
                className="inline-flex items-center justify-between w-full text-[var(--muted)] hover:text-white transition-colors duration-300 group"
              >
                <span>Paris</span>
                <span className="font-bold text-xs text-white/40 group-hover:text-[var(--terracotta)] transition-colors tabular-nums">
                  CDG
                </span>
              </Link>
            </li>
          </ul>
        </div>

        {/* 4. Policies & Assurances */}
        <div className="lg:col-span-2">
          <h5 className="text-[18px] font-bold leading-none text-white mb-5">
            Assurances
          </h5>
          <ul className="space-y-3 text-[14px]">
            <li>
              <button
                type="button"
                onClick={() => handleNavClick("#assurance")}
                className="text-left text-[var(--muted)] hover:text-white transition-colors duration-300 cursor-pointer"
              >
                Conditions of Carriage
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => handleNavClick("#assurance")}
                className="text-left text-[var(--muted)] hover:text-white transition-colors duration-300 cursor-pointer"
              >
                Baggage Allowance
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => handleNavClick("#assurance")}
                className="text-left text-[var(--muted)] hover:text-white transition-colors duration-300 cursor-pointer"
              >
                Cancellation & Refund
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => handleNavClick("#assurance")}
                className="text-left text-[var(--muted)] hover:text-white transition-colors duration-300 cursor-pointer"
              >
                Passenger Rights
              </button>
            </li>
          </ul>
        </div>
      </div>

      {/* Bottom Legal Row */}
      <div className="max-w-[1440px] mx-auto pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-sans">
        <p className="text-[var(--muted)]">© 2026 Voya Travel Platform. All rights reserved.</p>

        <div className="flex items-center gap-6 text-[var(--muted)]">
          <button
            type="button"
            onClick={() => handleNavClick("#assurance")}
            className="hover:text-white transition-colors duration-300 cursor-pointer"
          >
            Terms of Service
          </button>
          <button
            type="button"
            onClick={() => handleNavClick("#assurance")}
            className="hover:text-white transition-colors duration-300 cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => handleNavClick("#assurance")}
            className="hover:text-white transition-colors duration-300 cursor-pointer"
          >
            Security
          </button>
        </div>

        <button
          type="button"
          onClick={scrollToTop}
          className="flex items-center gap-2 text-[var(--muted)] hover:text-white transition-colors duration-300 cursor-pointer group"
          aria-label="Back to top of page"
        >
          <span>Back to top</span>
          <ArrowUpIcon className="w-3.5 h-3.5 transition-transform duration-300 group-hover:-translate-y-0.5" />
        </button>
      </div>
    </footer>
  );
}
