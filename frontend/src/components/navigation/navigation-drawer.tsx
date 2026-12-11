"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import { CloseIcon } from "@/components/ui/icons";
import { FlightsReturnLink } from "@/components/flights/flights-back-link";
import { useAuth } from "@/components/providers/auth-provider";
import { PlatformRole, SessionUser } from "@/types/flights";
import { cn } from "@/lib/utils";

export type { PlatformRole };
export type DrawerUser = SessionUser;

interface NavigationItem {
  label: string;
  href?: string;
  comingSoon?: boolean;
}

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: SessionUser | null;
}

const EXPLORE_ITEMS: NavigationItem[] = [
  { label: "Home", href: "/" },
  { label: "Flights", href: "/flights" },
  { label: "Hotels", href: "/hotels" },
  { label: "Itineraries", href: "/itineraries" },
  { label: "Travel Journal", comingSoon: true },
];

const CURRENCIES = ["USD", "EUR", "GBP", "EGP"] as const;
const ROLE_LABELS: Record<PlatformRole, string> = {
  REGISTERED_USER: "Traveler",
  AIRLINE_MODERATOR: "Airline Partner",
  HOTEL_MODERATOR: "Hotel Partner",
  ADMINISTRATOR: "Administrator",
};
const emptySubscribe = () => () => {};

function getPortalItems(user?: SessionUser | null): NavigationItem[] {
  if (!user?.role) {
    return [
      { label: "Sign In", href: "/login" },
      { label: "Create Account", href: "/login?mode=register" },
      { label: "Travel Assurance", href: "/#assurance" },
    ];
  }
  const base: NavigationItem[] = [
    { label: "My Bookings & E-Tickets", href: "/bookings/flights" },
    { label: "My Hotel Bookings", href: "/hotel-bookings" },
    { label: "My Itineraries", href: "/itineraries/mine" },
    { label: "Profile & security", href: "/account" },
  ];
  if (user.role === "ADMINISTRATOR") {
    base.unshift({ label: "Administration", href: "/admin" });
  } else if (user.role === "AIRLINE_MODERATOR") {
    base.unshift({ label: "Airline Dashboard", href: "/moderator/airline" });
  } else if (user.role === "HOTEL_MODERATOR") {
    base.unshift({ label: "Hotel Dashboard", href: "/hotels/manage" });
  }
  return base;
}

function DrawerNavLink({
  item,
  isActive,
  onClose,
}: { item: NavigationItem; isActive?: boolean; onClose: () => void }) {
  if (item.href && !item.comingSoon) {
    const linkClass = cn(
      "text-[18px] leading-snug transition-colors duration-200 inline-block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)]",
      isActive
        ? "font-semibold text-[var(--ink)] underline underline-offset-4"
        : "font-normal text-[var(--ink)]/80 hover:text-[var(--ink)]"
    );
    if (item.href === "/flights") {
      return (
        <FlightsReturnLink onClick={onClose} className={linkClass}>
          {item.label}
        </FlightsReturnLink>
      );
    }
    return (
      <Link href={item.href} onClick={onClose} className={linkClass}>
        {item.label}
      </Link>
    );
  }
  return (
    <span className="inline-flex items-baseline gap-2.5 text-[18px] leading-snug text-[var(--ink)]/40 cursor-default select-none">
      <span>{item.label}</span>
      <span className="text-[12px] font-normal text-[var(--muted)]">Coming soon</span>
    </span>
  );
}

export function NavigationDrawer({
  isOpen,
  onClose,
  currentUser,
}: NavigationDrawerProps) {
  const pathname = usePathname();
  const router = useRouter();
  const lenis = useLenis();
  const { user: sessionUser, logout } = useAuth();
  const activeUser = currentUser !== undefined ? currentUser : sessionUser;
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("USD");
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const handleClose = useEffectEvent(() => onClose());

  useEffect(() => {
    if (!isOpen) return;

    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 60);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
    };
  }, [isOpen, lenis]);

  const portalItems = getPortalItems(activeUser);

  if (!isMounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          {/* Dimmed Backdrop */}
          <m.div
            key="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-[var(--ink)]/35 backdrop-blur-[2px]"
          />

          {/* Right-Anchored White Panel */}
          <m.aside
            key="drawer-panel"
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-label="Platform navigation"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full sm:w-[74vw] lg:w-[56vw] max-w-[760px] h-full bg-white text-[var(--ink)] border-l border-[var(--rule)] flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-6 sm:py-8 overflow-y-auto"
          >
            {/* Top Row: Matching Circular Close Control */}
            <div className="flex items-center justify-end">
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="w-12 h-12 rounded-full bg-[var(--ink)] text-white hover:bg-[var(--midnight)] flex items-center justify-center transition-colors duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* 2-Column Navigation Grid */}
            <nav
              aria-label="Full platform directory"
              className="grid grid-cols-1 sm:grid-cols-2 gap-12 sm:gap-10 my-auto py-10"
            >
              {/* Column 1: Explore */}
              <div>
                <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)] mb-6">
                  Explore
                </h2>
                <ul className="space-y-4">
                  {EXPLORE_ITEMS.map((item) => (
                    <li key={item.label}>
                      <DrawerNavLink
                        item={item}
                        isActive={item.href ? pathname === item.href : false}
                        onClose={onClose}
                      />
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 2: Account & Portal */}
              <div>
                <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)] mb-6">
                  {activeUser?.role ? "Portal" : "Account"}
                </h2>
                <ul className="space-y-4">
                  {portalItems.map((item) => (
                    <li key={item.label}>
                      <DrawerNavLink item={item} onClose={onClose} />
                    </li>
                  ))}
                </ul>
              </div>
            </nav>

            {/* Drawer Footer: Currency Preference */}
            <div className="border-t border-[var(--rule)] pt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-[var(--muted)]">
                  Currency
                </span>
                <div
                  role="group"
                  aria-label="Display currency"
                  className="flex items-center gap-1.5"
                >
                  {CURRENCIES.map((code) => {
                    const selected = currency === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setCurrency(code)}
                        aria-pressed={selected}
                        className={cn(
                          "px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer",
                          selected
                            ? "bg-[var(--ink)] text-white"
                            : "bg-[var(--panel-gray)] text-[var(--ink)]/75 hover:text-[var(--ink)]"
                        )}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeUser ? (
                <div className="flex items-center gap-4">
                  <div className="flex flex-col sm:items-end text-xs">
                    <span className="font-semibold text-[var(--ink)]">{activeUser.name}</span>
                    <span className="text-[var(--muted)]">{ROLE_LABELS[activeUser.role] || "Traveler"}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      onClose();
                      router.refresh();
                    }}
                    className="px-4 py-1.5 rounded-full border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--ink)] transition-colors cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              ) : null}
            </div>
          </m.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
