"use client";

import { wordmarkPaths } from "./wordmark-paths";
import { cn } from "@/lib/utils";

interface VoyaWordmarkProps {
  className?: string;
  size?: "hero" | "header" | "footer";
}

interface VoyaMonogramProps {
  className?: string;
  size?: number;
}

/**
 * Custom Swiss-aviation SVG wordmark for Voya (Direction 1):
 * - Drawn on a display-bold neo-grotesk geometric grid harmonized with Hanken Grotesk.
 * - Signature 19-degree aerodynamic winglet bevel on the ascending right arm of 'V',
 *   echoed by a parallel 19-degree bevel terminating the geometric 'y' descender.
 * - Zero external webfont dependency (eliminates Arimo font download & FOUT).
 */
export function VoyaWordmark({ className, size = "hero" }: VoyaWordmarkProps) {
  const sizeClasses = {
    hero: "h-[clamp(72px,10.6vw,160px)] w-auto",
    header: "h-[30px] sm:h-[36px] w-auto",
    footer: "h-[30px] sm:h-[36px] w-auto",
  }[size];

  return (
    <svg
      viewBox="0 0 2124 945"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Voya"
      className={cn("inline-block select-none overflow-visible", sizeClasses, className)}
    >
      {/* Bespoke Winglet-Bevel V (19° ascending right wingtip bevel) */}
      <path
        d={wordmarkPaths[0]}
        fill="currentColor"
      />
      {/* Geometric o (optically tucked beneath the V wing) */}
      <path
        d={wordmarkPaths[1]}
        fill="currentColor"
      />
      {/* Geometric y with parallel 19° aerodynamic tail bevel */}
      <path
        d={wordmarkPaths[2]}
        fill="currentColor"
      />
      {/* Double-storey architectural a */}
      <path
        d={wordmarkPaths[3]}
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Standalone Winglet-Bevel 'V' monogram housed in Voya's signature curved-BR architectural tile.
 */
export function VoyaMonogram({ className, size = 32 }: VoyaMonogramProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Voya"
      className={cn("inline-block select-none", className)}
    >
      <path d="M0 0H64V44A20 20 0 0 1 44 64H0V0Z" fill="#000d10" />
      <path
        d="M29.13 51.00L15.52 17.14L22.89 17.14L31.63 39.99L39.92 17.95L48.48 15.00L34.08 51.00Z"
        fill="#ffffff"
      />
    </svg>
  );
}
