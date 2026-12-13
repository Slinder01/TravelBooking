"use client";

import { useEffect, useRef, useState, ViewTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { MenuIcon } from "@/components/ui/icons";
import { NavigationDrawer } from "@/components/navigation/navigation-drawer";
import { NotificationsPopover } from "@/components/navigation/notifications-popover";
import { m, useScroll, useTransform } from "motion/react";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import { FlightSearchBar } from "@/components/flights/flight-search-bar";
import { FlightSearchParams } from "@/types/flights";

const HeroAtmosphericStage = dynamic(
  () =>
    import("./hero-atmospheric-stage").then((mod) => mod.HeroAtmosphericStage),
  {
    ssr: false,
  }
);

interface AtmosphericHeroProps {
  onSearch?: (params: FlightSearchParams) => void;
  initialSearchValues?: Partial<FlightSearchParams>;
}

export function AtmosphericHero({
  onSearch,
  initialSearchValues,
}: AtmosphericHeroProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isStageReady, setIsStageReady] = useState(false);

  // Mutable refs keep 60fps Three.js uniforms completely outside React state
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const scrollTargetRef = useRef(0);

  // Scroll-linked parallax as visitor descends toward platform guarantees
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const wordmarkParallax = useTransform(scrollYProgress, [0, 1], [0, 24]);

  useEffect(() => {
    const unsubscribe = scrollYProgress.on("change", (latest) => {
      scrollTargetRef.current = latest;
    });
    return () => unsubscribe();
  }, [scrollYProgress]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const clampedX = Math.max(-1, Math.min(1, nx));
    const clampedY = Math.max(-1, Math.min(1, ny));

    // Gentle dampened banking on touch devices without blocking vertical scroll
    const scale = e.pointerType === "touch" ? 0.55 : 1.0;
    pointerTargetRef.current = { x: clampedX * scale, y: clampedY * scale };
  };

  const handlePointerLeave = () => {
    pointerTargetRef.current = { x: 0, y: 0 };
  };

  return (
    <section
      ref={heroRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full min-h-[100svh] lg:min-h-[880px] bg-gradient-to-b from-[#6b98cb] via-[#c7dcf0] to-white overflow-x-clip overflow-y-visible flex flex-col justify-between pt-6 sm:pt-8 pb-6 px-4 sm:px-12 lg:px-[60px] border-b border-[var(--rule)]"
    >
      {/* Instant-LCP static initial-pose poster (SSR first paint -> dissolves seamlessly as 3D hydrates) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none select-none z-0 overflow-hidden"
      >
        <Image
          src="/images/hero-a350-poster.webp"
          alt=""
          fill
          priority
          quality={92}
          sizes="100vw"
          className={`object-cover object-center transition-opacity duration-500 ease-out ${
            isStageReady ? "opacity-0" : "opacity-100"
          }`}
        />
      </div>

      {/* Unified Single-Context WebGL2 Stage: Morning Sky, Perspective Clouds, 3D A350 & Foreground Mist */}
      <HeroAtmosphericStage
        pointerRef={pointerTargetRef}
        scrollRef={scrollTargetRef}
        onReady={() => setIsStageReady(true)}
        onContextLostFallback={() => setIsStageReady(false)}
      />

      {/* Top Header Region: Monumental Wordmark on Left + Navigation & Opening Promise on Right */}
      <header className="relative z-20 w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <m.div
          style={{ y: wordmarkParallax }}
          className="lg:col-span-6 flex flex-col"
        >
          <Link
            href="/"
            className="inline-block w-fit group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)]"
          >
            <VoyaWordmark size="hero" className="text-[var(--ink)] block" />
          </Link>
        </m.div>

        <div className="lg:col-span-6 flex flex-col lg:items-end justify-between">
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-6 sm:gap-8 text-[16px] sm:text-[19.7px] text-[var(--ink)] font-normal mb-6 lg:mb-8 lg:pt-1"
          >
            <Link
              href="/flights"
              className="hover:text-[#303131] transition-colors duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)]"
            >
              Flights
            </Link>
            <Link
              href="#assurance"
              className="hover:text-[#303131] transition-colors duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)]"
            >
              Assurance
            </Link>
            <NotificationsPopover size="lg" />
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={isMenuOpen}
              className="w-12 h-12 rounded-full bg-[var(--ink)] text-white hover:bg-[var(--midnight)] flex items-center justify-center transition-colors duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
          </nav>

          <NavigationDrawer
            isOpen={isMenuOpen}
            onClose={() => setIsMenuOpen(false)}
          />

          <div className="lg:text-right max-w-[44rem] lg:ml-auto">
            <h1 className="text-[clamp(32px,3.75vw,54px)] font-bold leading-[0.93] tracking-[-0.02em] text-[var(--ink)]">
              Altitude and assurance
              <br className="hidden lg:inline" /> in every reservation.
            </h1>
          </div>
        </div>
      </header>

      {/* Open Atmospheric Sky Corridor (Unobstructed Stage for the Full-Bleed 3D A350) */}
      <div
        aria-hidden="true"
        className="flex-1 min-h-[260px] sm:min-h-[380px] lg:min-h-[430px] pointer-events-none select-none"
      />

      {/* Horizon-Docked Flight Search Console */}
      <ViewTransition name="voya-search-console" share="vt-morph" default="none">
        <div className="relative z-30 w-full max-w-[1180px] mx-auto pt-2 pb-1">
          <FlightSearchBar
            initialValues={initialSearchValues}
            onSearch={onSearch}
          />
        </div>
      </ViewTransition>
    </section>
  );
}
