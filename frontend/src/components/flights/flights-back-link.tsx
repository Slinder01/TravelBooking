"use client";

import { ReactNode, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  getLastFlightSearchHref,
  subscribeLastFlightSearch,
} from "@/lib/flight-search-persistence";

interface FlightsReturnLinkProps {
  children: ReactNode;
  className?: string;
  transitionTypes?: string[];
  onClick?: () => void;
}

export function FlightsReturnLink({
  children,
  className,
  transitionTypes,
  onClick,
}: FlightsReturnLinkProps) {
  const href = useSyncExternalStore(
    subscribeLastFlightSearch,
    getLastFlightSearchHref,
    () => "/flights"
  );

  return (
    <Link
      href={href}
      transitionTypes={transitionTypes}
      onClick={onClick}
      className={className}
    >
      {children}
    </Link>
  );
}
