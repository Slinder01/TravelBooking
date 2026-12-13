"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { useLenis } from "lenis/react";
import { toast } from "sonner";
import { BellIcon, BellReadIcon, CloseIcon } from "@/components/ui/icons";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { useAuth } from "@/components/providers/auth-provider";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NotificationItem,
} from "@/lib/notifications-api";
import { useViewportPopoverShift } from "@/lib/use-viewport-popover";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

const SHORT_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

function formatShortTimestamp(iso?: string): string {
  if (!iso) return "";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return SHORT_TIMESTAMP_FORMATTER.format(dt);
  } catch {
    return "";
  }
}

function NotificationsMobilePortalSheet({
  isOpen,
  items,
  unreadCount,
  isLoading,
  isBusy,
  onMarkAllRead,
  onSelectNotification,
  onClose,
}: {
  isOpen: boolean;
  items: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  isBusy: boolean;
  onMarkAllRead: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div data-notifications-portal="true" className="sm:hidden">
          <m.button
            type="button"
            tabIndex={-1}
            aria-label="Close notifications"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--ink)]/50 backdrop-blur-sm z-[100] border-0 p-0 cursor-pointer w-full h-full"
          />
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="fixed inset-x-0 bottom-0 z-[101] bg-white text-[var(--ink)] border-t border-[var(--ink)] rounded-t-[24px] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-hidden"
          >
            <NotificationListContent
              items={items}
              unreadCount={unreadCount}
              isLoading={isLoading}
              isBusy={isBusy}
              onMarkAllRead={onMarkAllRead}
              onSelectNotification={onSelectNotification}
              onClose={onClose}
              mobileHeader
            />
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function NotificationListContent({
  items,
  unreadCount,
  isLoading,
  isBusy,
  onMarkAllRead,
  onSelectNotification,
  onClose,
  mobileHeader,
}: {
  items: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  isBusy: boolean;
  onMarkAllRead: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onClose: () => void;
  mobileHeader?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--rule)]">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-[var(--ink)]">Notifications</span>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[var(--ink)] text-white tabular-nums">
              {unreadCount} new
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onMarkAllRead}
              className="text-[11px] font-semibold text-[var(--ink)] hover:text-[var(--terracotta)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {isBusy ? "Updating…" : "Mark all read"}
            </button>
          )}
          {mobileHeader && (
            <button
              type="button"
              aria-label="Close notifications"
              onClick={onClose}
              className="w-8 h-8 rounded-full border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        data-lenis-prevent
        className="max-h-[min(62vh,380px)] min-h-[184px] overflow-y-auto overscroll-contain flex flex-col"
      >
        <AnimatePresence mode="wait" initial={false}>
          {isLoading ? (
            <m.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="divide-y divide-[var(--rule)]"
              aria-label="Loading notifications"
            >
              {[0, 1].map((row) => (
                <div key={row} className="px-4 py-3.5 flex items-start gap-3">
                  <span className="mt-1.5 w-2 h-2 rounded-full bg-[var(--rule)] flex-shrink-0 animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="h-3 w-32 rounded-full bg-[var(--panel-gray)] animate-pulse" />
                      <span className="h-2.5 w-14 rounded-full bg-[var(--panel-gray)] animate-pulse" />
                    </div>
                    <span className="block h-2.5 w-full rounded-full bg-[var(--panel-gray)]/80 animate-pulse" />
                    <span className="block h-2.5 w-2/3 rounded-full bg-[var(--panel-gray)]/70 animate-pulse" />
                  </div>
                </div>
              ))}
            </m.div>
          ) : items.length === 0 ? (
            <m.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2"
            >
              <div className="w-10 h-10 rounded-full bg-[var(--panel-gray)] mx-auto flex items-center justify-center text-[var(--muted)]">
                <BellReadIcon className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-[var(--ink)]">You&apos;re all caught up</p>
              <p className="text-[11px] text-[var(--muted)]">
                Booking updates, schedule changes, and refunds appear here.
              </p>
            </m.div>
          ) : (
            <m.div
              key="list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="divide-y divide-[var(--rule)]"
            >
              {items.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => onSelectNotification(item)}
                  className={cn(
                    "w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start gap-3",
                    item.isRead
                      ? "bg-white hover:bg-[var(--panel-gray)]/50"
                      : "bg-[var(--panel-gray)]/60 hover:bg-[var(--panel-gray)]"
                  )}
                >
                  <span
                    className={cn(
                      "mt-1.5 w-2 h-2 rounded-full flex-shrink-0",
                      item.isRead ? "bg-[var(--rule)]" : "bg-[var(--terracotta)]"
                    )}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          "text-xs truncate",
                          item.isRead
                            ? "font-medium text-[var(--ink)]"
                            : "font-bold text-[var(--ink)]"
                        )}
                      >
                        {item.title}
                      </span>
                      <span className="text-[10px] text-[var(--muted)] flex-shrink-0 tabular-nums">
                        {formatShortTimestamp(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] line-clamp-2 leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                </button>
              ))}
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function NotificationsPopover({ size = "md" }: { size?: "md" | "lg" }) {
  const { user } = useAuth();
  const router = useRouter();
  const lenis = useLenis();
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const hasLoaded = Boolean(user && loadedUserId === user.id);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { ref: desktopRef, shiftX } = useViewportPopoverShift<HTMLDivElement>();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const loadFeed = useCallback(async (withSpinner = false) => {
    if (!user) return;
    if (withSpinner) setIsLoading(true);
    try {
      const res = await fetchNotifications(20);
      setItems(Array.isArray(res.items) ? res.items : []);
      setUnreadCount(typeof res.unreadCount === "number" ? res.unreadCount : 0);
    } catch {
      // Silently ignore transient fetch issues when user navigates rapidly
    } finally {
      setLoadedUserId(user.id);
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const uid = user.id;
    let cancelled = false;
    void fetchNotifications(20)
      .then((res) => {
        if (cancelled) return;
        setItems(Array.isArray(res.items) ? res.items : []);
        setUnreadCount(typeof res.unreadCount === "number" ? res.unreadCount : 0);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadedUserId(uid);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (containerRef.current && containerRef.current.contains(target)) return;
      if (target.closest('[data-notifications-portal="true"]')) return;
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined" || window.innerWidth >= 640) return;
    lenis?.stop();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      lenis?.start();
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, lenis]);

  if (!user) {
    return null;
  }

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      // Only show skeleton if the initial background fetch has not completed yet;
      // otherwise refresh silently in the background with zero flash or height jump.
      void loadFeed(!hasLoaded);
    }
  };

  const handleMarkAllRead = async () => {
    if (isBusy || unreadCount === 0) return;
    try {
      setIsBusy(true);
      await markAllNotificationsRead();
      setItems((prev) => prev.map((it) => ({ ...it, isRead: true })));
      setUnreadCount(0);
    } catch {
      toast.error("Could not mark notifications as read.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleSelectNotification = async (item: NotificationItem) => {
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((it) => (it._id === item._id ? { ...it, isRead: true } : it))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      markNotificationRead(item._id).catch(() => {});
    }
    setIsOpen(false);
    if (item.linkUrl) {
      router.push(item.linkUrl);
    }
  };

  const btnDim = size === "lg" ? "w-12 h-12" : "w-11 h-11";

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Open notifications"
        aria-expanded={isOpen}
        className={cn(
          btnDim,
          "relative rounded-full border flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]",
          TACTILE_BUTTON,
          isOpen
            ? "bg-[var(--ink)] text-white border-[var(--ink)]"
            : "bg-white text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
        )}
      >
        <BellIcon className="w-5 h-5" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <m.span
              key="unread-badge"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 520, damping: 22 }}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--terracotta)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </m.span>
          )}
        </AnimatePresence>
      </button>

      {isMounted &&
        createPortal(
          <NotificationsMobilePortalSheet
            isOpen={isOpen}
            items={items}
            unreadCount={unreadCount}
            isLoading={!hasLoaded && isLoading}
            isBusy={isBusy}
            onMarkAllRead={handleMarkAllRead}
            onSelectNotification={handleSelectNotification}
            onClose={() => setIsOpen(false)}
          />,
          document.body
        )}

      <AnimatePresence>
        {isOpen && (
          <m.div
            key="notifications-desktop-popover"
            ref={desktopRef}
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: -6, scale: 0.97, x: shiftX }}
            animate={{ opacity: 1, y: 0, scale: 1, x: shiftX }}
            exit={{ opacity: 0, y: -4, scale: 0.98, x: shiftX }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="hidden sm:block absolute right-0 top-full mt-2.5 z-50 w-[360px] max-w-[calc(100vw-2rem)] origin-top-right bg-white text-[var(--ink)] border border-[var(--ink)] rounded-none rounded-br-[25px] shadow-[0_20px_48px_-20px_rgba(9,15,19,0.22)] overflow-hidden"
          >
            <NotificationListContent
              items={items}
              unreadCount={unreadCount}
              isLoading={!hasLoaded && isLoading}
              isBusy={isBusy}
              onMarkAllRead={handleMarkAllRead}
              onSelectNotification={handleSelectNotification}
              onClose={() => setIsOpen(false)}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
