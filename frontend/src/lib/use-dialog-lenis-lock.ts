"use client";

import { useEffect } from "react";
import { useLenis } from "lenis/react";

/**
 * Stops root Lenis scrolling whenever a native <dialog> element has its `open` attribute set,
 * and restores scrolling on close or unmount.
 */
export function useDialogLenisLock(
  dialogRef: React.RefObject<HTMLDialogElement | null>
): void {
  const lenis = useLenis();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !lenis) return;

    const syncLock = () => {
      if (dialog.open) {
        lenis.stop();
      } else {
        lenis.start();
      }
    };

    syncLock();
    const observer = new MutationObserver(syncLock);
    observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });

    return () => {
      observer.disconnect();
      lenis.start();
    };
  }, [dialogRef, lenis]);
}
