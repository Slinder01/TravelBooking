"use client";

import { useLinkStatus } from "next/link";

/**
 * Native Next.js 16 link pending indicator.
 * Renders a zero-CLS terracotta hairline sweep beneath the clicked navigation link
 * during dynamic route transitions.
 */
export function NavLinkPendingUnderline() {
  const { pending } = useLinkStatus();

  return (
    <span
      aria-hidden="true"
      data-pending={pending ? "true" : "false"}
      className={
        pending
          ? "absolute left-0 right-0 -bottom-1.5 h-[1.5px] overflow-hidden pointer-events-none"
          : "absolute left-0 right-0 -bottom-1.5 h-[1.5px] overflow-hidden opacity-0 pointer-events-none"
      }
    >
      <span
        className={
          pending
            ? "block w-full h-full bg-[var(--terracotta)] origin-left voya-link-sweep"
            : "block w-full h-full bg-transparent"
        }
      />
    </span>
  );
}
