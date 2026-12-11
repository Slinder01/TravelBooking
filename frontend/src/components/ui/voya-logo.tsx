"use client";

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
        d="M280.2 741L0 44L151.7 44L331.7 514.4L502.2 60.7L678.5 0L382 741Z"
        fill="currentColor"
      />
      {/* Geometric o (optically tucked beneath the V wing) */}
      <path
        d="M876.2 751.2Q804.3 751.2 747.7 717.9Q691 684.7 658.6 626.4Q626.1 568.1 626.1 493.7Q626.1 419.3 658.4 361.4Q690.7 303.6 747.4 270.7Q804 237.8 876.2 237.8Q948.4 237.8 1004.4 270.6Q1060.4 303.4 1092.8 361.4Q1125.3 419.4 1125.3 494Q1125.3 568 1093 626.2Q1060.7 684.4 1004.4 717.8Q948.1 751.2 876.2 751.2ZM876.5 635.1Q913.1 635.1 939.3 618.4Q965.6 601.6 979.2 569.8Q992.8 537.9 992.8 493.9Q992.8 449.1 979.2 417.9Q965.6 386.8 939.3 370.2Q913.1 353.6 876.5 353.6Q839 353.6 812.6 370.3Q786.3 387.1 772.3 418.1Q758.4 449.1 758.4 493.9Q758.4 537.9 772.3 569.8Q786.3 601.6 812.6 618.4Q839 635.1 876.5 635.1Z"
        fill="currentColor"
      />
      {/* Geometric y with parallel 19° aerodynamic tail bevel */}
      <path
        d="M1230.3 944.7L1331.5 700.4L1146.7 248L1291.6 248L1401.7 568.6L1514.3 248L1656.7 248L1396.7 887.4Z"
        fill="currentColor"
      />
      {/* Double-storey architectural a */}
      <path
        d="M2002 741 1991.7 671.5V429.1Q1991.7 388 1964.9 368.5Q1938.1 349 1894.1 349Q1854.8 349 1813.3 364.1Q1771.8 379.1 1741 405.2L1677.8 314.3Q1731.8 272.8 1786.6 255.3Q1841.4 237.8 1905.1 237.8Q2007.9 237.8 2065.6 288.9Q2123.2 340 2123.2 429.1V741ZM1856.3 751.2Q1802.5 751.2 1759.5 730.9Q1716.6 710.7 1691.9 673.6Q1667.3 636.4 1667.3 587.5Q1667.3 545.1 1685.2 514.1Q1703.2 483 1732.8 466.3Q1756.6 452.2 1786.9 446.1Q1817.1 439.9 1851.2 439.9H2002.6V537.8H1870.4Q1855.6 537.8 1842.1 540.3Q1828.5 542.9 1818.4 550.1Q1809.8 556.5 1804.8 566.1Q1799.8 575.7 1799.8 587.8Q1799.8 613.8 1820.5 629.3Q1841.2 644.7 1875.8 644.7Q1907.5 644.7 1933.8 631.1Q1960.1 617.5 1975.9 593.7Q1991.7 570 1991.7 539.5L2024.6 610.8Q2009.2 662.3 1982.8 693.2Q1956.5 724.2 1923.9 737.7Q1891.3 751.2 1856.3 751.2Z"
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
