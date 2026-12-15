"use client";

import { useEffect, useRef, useState, useSyncExternalStore, ViewTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { MenuIcon } from "@/components/ui/icons";
import { NavigationDrawer } from "@/components/navigation/navigation-drawer";
import { NotificationsPopover } from "@/components/navigation/notifications-popover";
import { m, useScroll, useTransform } from "motion/react";
import { VoyaWordmark } from "@/components/ui/voya-logo";
import { VoyaLoadingScreen } from "@/components/ui/voya-loading-screen";
import { FlightSearchBar } from "@/components/flights/flight-search-bar";
import { NavLinkPendingUnderline } from "@/components/navigation/nav-link-pending";
import { FlightSearchParams } from "@/types/flights";

const HERO_SEEN_STORAGE_KEY = "voya_hero_seen";
// Doherty-threshold hysteresis: good devices (<450ms) never show a loading screen at all;
// slower loads (>450ms) fade in the full curtain and hold >=750ms so it never blinks.
const HERO_SHOW_DELAY_MS = 450;
const HERO_MIN_VISIBLE_MS = 750;
const HERO_FAILSAFE_MS = 3500;

function subscribeHeroSeen() {
  return () => {};
}

function getHeroSeenSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(HERO_SEEN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getHeroSeenServerSnapshot(): boolean {
  return false;
}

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
  const shownAtRef = useRef<number | null>(null);
  const readyRef = useRef<boolean>(false);
  const isRepeatSession = useSyncExternalStore(
    subscribeHeroSeen,
    getHeroSeenSnapshot,
    getHeroSeenServerSnapshot
  );
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [loadProgress, setLoadProgress] = useState(8);
  const [showCurtain, setShowCurtain] = useState(false);
  const [isStageReady, setIsStageReady] = useState(false);
  const [curtainRemoved, setCurtainRemoved] = useState(false);
  const [contextFailed, setContextFailed] = useState(false);

  useEffect(() => {
    const showTimer = window.setTimeout(() => {
      if (!readyRef.current && !isRepeatSession) {
        shownAtRef.current = performance.now();
        setShowCurtain(true);
      }
    }, HERO_SHOW_DELAY_MS);

    const failsafe = window.setTimeout(() => {
      readyRef.current = true;
      setLoadProgress(100);
      setIsStageReady(true);
    }, HERO_FAILSAFE_MS);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(failsafe);
    };
  }, [isRepeatSession]);

  useEffect(() => {
    if (!isStageReady) return;
    if (!showCurtain) {
      try {
        window.sessionStorage.setItem(HERO_SEEN_STORAGE_KEY, "1");
        document.documentElement.setAttribute("data-hero-seen", "1");
      } catch {
        // ignore storage errors
      }
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(HERO_SEEN_STORAGE_KEY, "1");
        document.documentElement.setAttribute("data-hero-seen", "1");
      } catch {
        // ignore storage errors
      }
      setCurtainRemoved(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [isStageReady, showCurtain]);

  const handleStageReady = () => {
    readyRef.current = true;
    setLoadProgress(100);
    if (shownAtRef.current === null) {
      // Loaded before the 220ms threshold: skip curtain completely (zero split-second flash!)
      setIsStageReady(true);
      return;
    }
    const visibleFor = performance.now() - shownAtRef.current;
    const remaining = Math.max(0, HERO_MIN_VISIBLE_MS - visibleFor);
    if (remaining === 0) {
      setIsStageReady(true);
    } else {
      window.setTimeout(() => setIsStageReady(true), remaining);
    }
  };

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
      {/* Hardware-failure fallback poster ONLY if WebGL2 context fails or model errors */}
      {contextFailed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none select-none z-0 overflow-hidden"
        >
          <Image
            src="/images/hero-a350-poster.webp"
            alt=""
            fill
            quality={92}
            sizes="100vw"
            className="object-cover object-center"
          />
        </div>
      )}

      {/* Unified Single-Context WebGL2 Stage: Morning Sky, Perspective Clouds, 3D A350 & Foreground Mist */}
      <HeroAtmosphericStage
        pointerRef={pointerTargetRef}
        scrollRef={scrollTargetRef}
        onProgress={(pct) => setLoadProgress((prev) => Math.max(prev, pct))}
        onReady={handleStageReady}
        onContextLostFallback={() => {
          setContextFailed(true);
          setIsStageReady(true);
        }}
      />

      {/* Delayed-show Full-Viewport Curtain: skips entirely on fast (<220ms) loads & repeat visits */}
      {showCurtain && !curtainRemoved && !contextFailed && (
        <VoyaLoadingScreen
          variant="hero"
          tone="sky"
          fullscreen
          progress={loadProgress}
          isReady={isStageReady}
          label="Preparing your journey"
        />
      )}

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
              className="relative hover:text-[#303131] transition-colors duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)]"
            >
              Flights
              <NavLinkPendingUnderline />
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
