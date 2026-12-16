"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import {
  AirportDesktopPopover,
  AirportDropdownViewProps,
  AirportMobileSheet,
} from "@/components/flights/airport-split-dropdown-views";

const emptySubscribe = () => () => {};

export function AirportSplitDropdown({
  airports,
  selectedIata,
  previewAirport,
  query,
  title,
  onQueryChange,
  onHoverAirport,
  onSelectAirport,
  onClose,
}: AirportDropdownViewProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const lenis = useLenis();

  const handleEscapeClose = useEffectEvent(() => {
    onClose();
  });

  // Mobile Lenis scroll-lock to prevent background canvas jitter
  useEffect(() => {
    if (typeof window === "undefined" || window.innerWidth >= 640) return;
    lenis?.stop();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      lenis?.start();
      document.body.style.overflow = prevOverflow;
    };
  }, [lenis]);

  // Escape key listener for accessible dismissal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleEscapeClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      {isMounted &&
        createPortal(
          <AirportMobileSheet
            airports={airports}
            selectedIata={selectedIata}
            query={query}
            title={title}
            onQueryChange={onQueryChange}
            onSelectAirport={onSelectAirport}
            onClose={onClose}
          />,
          document.body
        )}

      <AirportDesktopPopover
        airports={airports}
        selectedIata={selectedIata}
        previewAirport={previewAirport}
        query={query}
        title={title}
        onQueryChange={onQueryChange}
        onHoverAirport={onHoverAirport}
        onSelectAirport={onSelectAirport}
        onClose={onClose}
      />
    </>
  );
}
