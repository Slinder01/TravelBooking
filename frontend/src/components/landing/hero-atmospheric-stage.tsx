"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { mountHeroAtmosphericStage } from "./hero-stage-engine";

interface HeroAtmosphericStageProps {
  pointerRef: React.RefObject<{ x: number; y: number }>;
  scrollRef: React.RefObject<number>;
  onProgress?: (percent: number) => void;
  onReady?: () => void;
  onContextLostFallback?: () => void;
}

export function HeroAtmosphericStage({
  pointerRef,
  scrollRef,
  onProgress,
  onReady,
  onContextLostFallback,
}: HeroAtmosphericStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [contextFailed, setContextFailed] = useState(false);

  const notifyProgress = useEffectEvent((percent: number) => {
    onProgress?.(percent);
  });

  const notifyReady = useEffectEvent(() => {
    setIsReady(true);
    onReady?.();
  });

  const notifyContextLost = useEffectEvent(() => {
    setContextFailed(true);
    onContextLostFallback?.();
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    return mountHeroAtmosphericStage({
      container,
      canvas,
      pointerRef,
      scrollRef,
      onProgress: notifyProgress,
      onReady: notifyReady,
      onContextLostFallback: notifyContextLost,
    });
  }, [pointerRef, scrollRef]);

  if (contextFailed) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none z-0 overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full block transition-opacity duration-500 ease-out ${
          isReady ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
