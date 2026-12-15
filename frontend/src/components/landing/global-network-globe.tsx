"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  NETWORK_CORRIDORS,
  SUPPORTED_GATEWAYS,
  type SupportedGateway,
} from "@/lib/world-coastlines";
import {
  createEarthGlobeEngine,
  type EarthGlobeController,
  type ProjectedPin,
} from "./earth-globe-engine";
import {
  GatewayDossierCard,
  GatewayTabRail,
} from "./global-network-globe-overlays";
import { VoyaLoadingScreen } from "@/components/ui/voya-loading-screen";

function formatLocalAirportTime(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
  } catch {
    return "--:--";
  }
}

export function GlobalNetworkGlobe() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<EarthGlobeController | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [activeCode, setActiveCode] = useState<string>("CAI");
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [globeReady, setGlobeReady] = useState(false);
  const [localTime, setLocalTime] = useState<string>("");

  const activeCodeRef = useRef(activeCode);
  const hoveredCodeRef = useRef(hoveredCode);

  useEffect(() => {
    activeCodeRef.current = activeCode;
  }, [activeCode]);

  useEffect(() => {
    hoveredCodeRef.current = hoveredCode;
  }, [hoveredCode]);

  const activeGateway: SupportedGateway = useMemo(
    () =>
      SUPPORTED_GATEWAYS.find((g) => g.iataCode === activeCode) ??
      SUPPORTED_GATEWAYS[0],
    [activeCode]
  );

  const connectedCities = useMemo(() => {
    const codes = new Set<string>();
    for (const [a, b] of NETWORK_CORRIDORS) {
      if (a === activeCode) codes.add(b);
      if (b === activeCode) codes.add(a);
    }
    return SUPPORTED_GATEWAYS.filter((g) => codes.has(g.iataCode));
  }, [activeCode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const handleProjectPins = (pins: ProjectedPin[]) => {
      const currentActive = activeCodeRef.current;
      const currentHovered = hoveredCodeRef.current;

      for (const pin of pins) {
        const el = labelRefs.current[pin.iataCode];
        if (!el) continue;

        const isShown =
          pin.visible &&
          (pin.iataCode === currentActive || pin.iataCode === currentHovered);

        if (!isShown) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }

        const fade = Math.min(1, Math.max(0, (pin.depth - 0.18) / 0.25));
        el.style.opacity = fade.toFixed(3);
        el.style.pointerEvents = fade > 0.35 ? "auto" : "none";
        const containerW = container.clientWidth;
        const containerH = container.clientHeight;
        const halfW = (el.offsetWidth || 96) / 2;
        const elH = el.offsetHeight || 28;
        const clampedX = Math.min(
          Math.max(pin.x, halfW + 8),
          Math.max(halfW + 8, containerW - halfW - 8)
        );
        const clampedY = Math.min(
          Math.max(pin.y, elH * 1.55 + 8),
          Math.max(elH * 1.55 + 8, containerH - 8)
        );
        el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -148%)`;
      }
    };

    const controller = createEarthGlobeEngine({
      canvas,
      container,
      initialGateway: "CAI",
      onSelectGateway: (code) => setActiveCode(code),
      onHoverGateway: (code) => setHoveredCode(code),
      onProjectPins: handleProjectPins,
      onReady: () => setGlobeReady(true),
    });
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const update = () => setLocalTime(formatLocalAirportTime(activeGateway.timezone));
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, [activeGateway.timezone]);

  const handleSelectGateway = (code: string) => {
    setActiveCode(code);
    controllerRef.current?.focusGateway(code);
  };

  return (
    <section
      id="network"
      aria-label="Global destinations network"
      className="relative w-full bg-gradient-to-b from-white via-[#ebf3fc] to-white py-16 sm:py-24 px-4 sm:px-12 lg:px-[60px] border-b border-[var(--rule)] overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto space-y-8 lg:space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-end">
          <div className="lg:col-span-7">
            <h2 className="text-[clamp(36px,4.4vw,60px)] font-bold leading-[0.96] tracking-[-0.03em] text-[var(--ink)]">
              Nine gateways. One connected journey
              <span className="text-[var(--terracotta)]">.</span>
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-[16px] sm:text-[18px] leading-[1.45] text-[var(--muted)] max-w-lg lg:ml-auto">
              Spin the globe or select any destination to inspect direct corridors, local airport time, and live bookings across five regions.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div
            ref={containerRef}
            data-lenis-prevent-touch
            className="lg:col-span-7 xl:col-span-8 relative w-full max-w-[360px] sm:max-w-none mx-auto h-[350px] sm:h-[520px] lg:h-[580px] select-none touch-none bg-[radial-gradient(ellipse_62%_60%_at_50%_50%,rgba(143,190,235,0.28)_0%,rgba(205,227,248,0.12)_48%,rgba(255,255,255,0)_74%)]"
          >
            <VoyaLoadingScreen
              variant="inline"
              tone="sky"
              isReady={globeReady}
              label="Mapping global routes"
            />
            <canvas
              ref={canvasRef}
              aria-label="Interactive 3D Earth showing Voya supported destinations"
              className={`block w-full h-full cursor-grab active:cursor-grabbing touch-none transition-opacity duration-500 ${
                globeReady ? "opacity-100" : "opacity-0"
              }`}
            />

            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {SUPPORTED_GATEWAYS.map((gw) => {
                const isActive = gw.iataCode === activeCode;
                return (
                  <button
                    key={gw.iataCode}
                    ref={(el) => {
                      labelRefs.current[gw.iataCode] = el;
                    }}
                    type="button"
                    onClick={() => handleSelectGateway(gw.iataCode)}
                    style={{ opacity: 0 }}
                    className={`absolute left-0 top-0 will-change-transform px-3 py-1 rounded-full text-xs font-bold tracking-wide tabular-nums border transition-colors duration-150 cursor-pointer whitespace-nowrap shadow-[0_8px_24px_-6px_rgba(9,15,19,0.22)] ${
                      isActive
                        ? "bg-[var(--ink)] text-white border-[var(--ink)] z-20"
                        : "bg-white/95 text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)] z-10"
                    }`}
                  >
                    <span>{gw.iataCode}</span>
                    <span
                      className={`ml-1.5 font-medium ${
                        isActive ? "text-white/80" : "text-[var(--muted)]"
                      }`}
                    >
                      · {gw.city}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <GatewayDossierCard
            activeGateway={activeGateway}
            localTime={localTime}
            connectedCities={connectedCities}
            onSelectGateway={handleSelectGateway}
          />
        </div>

        <GatewayTabRail
          activeCode={activeCode}
          onSelectGateway={handleSelectGateway}
        />
      </div>
    </section>
  );
}
