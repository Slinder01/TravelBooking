"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Computes a horizontal translateX pixel nudge so desktop anchored popovers
 * stay cleanly inside the viewport [padding, innerWidth - padding] on narrow widths.
 */
export function useViewportPopoverShift<T extends HTMLElement>(padding = 16) {
  const ref = useRef<T | null>(null);
  const [shiftX, setShiftX] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (!el || typeof window === "undefined") return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0) return;

      const currentLeft = rect.left - shiftX;
      const currentRight = rect.right - shiftX;

      let nextShift = 0;
      if (currentLeft < padding) {
        nextShift = padding - currentLeft;
      } else if (currentRight > window.innerWidth - padding) {
        nextShift = window.innerWidth - padding - currentRight;
      }

      if (Math.abs(nextShift - shiftX) > 0.5) {
        setShiftX(Math.round(nextShift));
      }
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [padding, shiftX]);

  return { ref, shiftX };
}
