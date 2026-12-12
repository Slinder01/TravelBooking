"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import { MenuIcon } from "@/components/ui/icons";
import { NavigationDrawer } from "@/components/navigation/navigation-drawer";
import { FlightsReturnLink } from "@/components/flights/flights-back-link";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";


export function SiteHeader() {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { user } = useAuth();

  return (
    <>
      <header
        style={{ viewTransitionName: "voya-site-header" }}
        className="sticky top-0 z-50 w-full border-b border-[var(--rule)] bg-white/95 backdrop-blur-md"
      >
        <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] h-20 flex items-center justify-between">
          {/* Brand Wordmark */}
          <Link
            href="/"
            className="inline-block group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)]"
          >
            <VoyaWordmark size="header" className="text-[var(--ink)] block" />
          </Link>

          {/* Clean Text-Only Primary Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-[15px] font-medium"
          >
            <FlightsReturnLink
              className={cn(
                "transition-colors underline-offset-4",
                pathname === "/flights"
                  ? "text-[var(--ink)] font-semibold underline"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              Flights
            </FlightsReturnLink>
            <Link
              href="/hotels"
              className={cn(
                "transition-colors underline-offset-4",
                pathname.startsWith("/hotels")
                  ? "text-[var(--ink)] font-semibold underline"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              Hotels
            </Link>
            <Link
              href="/itineraries"
              className={cn(
                "transition-colors underline-offset-4",
                pathname.startsWith("/itineraries")
                  ? "text-[var(--ink)] font-semibold underline"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              Itineraries
            </Link>
            <Link
              href="/journal"
              aria-current={pathname === "/journal" ? "page" : undefined}
              className={cn(
                "transition-colors underline-offset-4",
                pathname.startsWith("/journal")
                  ? "text-[var(--ink)] font-semibold underline"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              Journal
            </Link>
          </nav>

          {/* Right Actions: Sign In / Active User + Circular Menu Trigger */}
          <div className="flex items-center gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                className="hidden sm:inline-flex h-11 px-5 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] text-sm font-medium hover:border-[var(--ink)] transition-colors items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
              >
                <span>{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                className="hidden sm:inline-flex h-11 px-5 rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] text-sm font-medium hover:border-[var(--ink)] transition-colors items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={isMenuOpen}
              className="w-11 h-11 rounded-full bg-[var(--ink)] text-white hover:bg-[var(--midnight)] transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <NavigationDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
      />
    </>
  );
}
