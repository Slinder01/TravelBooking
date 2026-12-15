"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import { CloseIcon, RestartIcon } from "@/components/ui/icons";
import { SlidingTabIndicator, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { FlightsReturnLink } from "@/components/flights/flights-back-link";
import { useAuth } from "@/components/providers/auth-provider";
import { useCurrency } from "@/components/providers/currency-provider";
import { updateAccountProfile } from "@/lib/account-api";
import { SUPPORTED_CURRENCIES } from "@/lib/currency-config";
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
  { label: "Travel Journal", href: "/journal" },];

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
    { label: "Saved & Favourites", href: "/favourites" },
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
  const { currency, setCurrency } = useCurrency();
  const activeUser = currentUser !== undefined ? currentUser : sessionUser;
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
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
            className="relative z-10 w-full sm:w-[74vw] lg:w-[56vw] max-w-[760px] h-full bg-white text-[var(--ink)] border-l border-[var(--rule)] flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-6 sm:py-8 overflow-y-auto overscroll-contain"
          >
            {/* Top Row: Matching Circular Close Control */}
            <div className="flex items-center justify-end">
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close navigation menu"
                  className={cn(
                    "w-12 h-12 rounded-full bg-[var(--ink)] text-white hover:bg-[var(--midnight)] flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
                    TACTILE_BUTTON
                  )}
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
                  {EXPLORE_ITEMS.map((item) => {
                    const active = item.href
                      ? item.href === "/"
                        ? pathname === "/"
                        : pathname === item.href || pathname.startsWith(`${item.href}/`)
                      : false;
                    return (
                      <li key={item.label}>
                        <DrawerNavLink
                          item={item}
                          isActive={active}
                          onClose={onClose}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Column 2: Account & Portal */}
              <div>
                <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)] mb-6">
                  {activeUser?.role ? "Portal" : "Account"}
                </h2>
                <ul className="space-y-4">
                  {portalItems.map((item) => {
                    const active = item.href
                      ? pathname === item.href || pathname.startsWith(`${item.href}/`)
                      : false;
                    return (
                      <li key={item.label}>
                        <DrawerNavLink item={item} isActive={active} onClose={onClose} />
                      </li>
                    );
                  })}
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
                  className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)]"
                >
                  {SUPPORTED_CURRENCIES.map((code) => {
                    const selected = currency === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setCurrency(code);
                          if (activeUser) {
                            void updateAccountProfile({ preferredCurrency: code }).catch(() => {});
                          }
                        }}
                        aria-pressed={selected}
                        className={cn(
                          "relative px-3 py-1 rounded-full text-xs font-semibold cursor-pointer",
                          TACTILE_BUTTON,
                          selected ? "text-white" : "text-[var(--ink)]/75 hover:text-[var(--ink)]"
                        )}
                      >
                        {selected && (
                          <SlidingTabIndicator
                            layoutId="drawer-currency-pill"
                            className="absolute inset-0 rounded-full bg-[var(--ink)]"
                          />
                        )}
                        <span className="relative z-10">{code}</span>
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
                    disabled={isSigningOut}
                    onClick={async () => {
                      if (isSigningOut) return;
                      setIsSigningOut(true);
                      try {
                        await logout();
                        onClose();
                        router.refresh();
                      } finally {
                        setIsSigningOut(false);
                      }
                    }}
                    className={cn(
                      "px-4 py-1.5 rounded-full border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50",
                      TACTILE_BUTTON
                    )}
                  >
                    {isSigningOut && <RestartIcon className="w-3 h-3 animate-spin" />}
                    <span>{isSigningOut ? "Signing out…" : "Sign Out"}</span>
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
