"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore, ViewTransition } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import { CaretLeftIcon, CaretRightIcon, CloseIcon } from "@/components/ui/icons";

const emptySubscribe = () => () => {};

function HotelLightboxPortal({
  isMounted,
  hotelName,
  images,
  activeIndex,
  onChangeIndex,
  onClose,
}: {
  isMounted: boolean;
  hotelName: string;
  images: string[];
  activeIndex: number | null;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
}) {
  if (!isMounted || typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {activeIndex !== null && (
        <m.div
          key="hotel-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${hotelName} photo gallery`}
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <m.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full flex flex-col items-center gap-4"
          >
            <div className="w-full flex items-center justify-between text-white">
              <span className="text-sm font-semibold tabular-nums">
                {hotelName} · {activeIndex + 1} / {images.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close gallery"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-90"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="relative w-full aspect-[16/10] bg-black overflow-hidden rounded-none rounded-br-[24px]">
              <AnimatePresence mode="wait" initial={false}>
                <m.img
                  key={images[activeIndex]}
                  src={images[activeIndex]}
                  alt={`${hotelName} gallery ${activeIndex + 1}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                  className="w-full h-full object-contain"
                />
              </AnimatePresence>
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((activeIndex - 1 + images.length) % images.length)}
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-90"
                  >
                    <CaretLeftIcon className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-90"
                  >
                    <CaretRightIcon className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface HotelPhotoGalleryProps {
  hotelName: string;
  images: string[];
  heroTransitionName?: string;
}

export function HotelPhotoGallery({
  hotelName,
  images,
  heroTransitionName,
}: HotelPhotoGalleryProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const handleLightboxKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") setActiveIndex(null);
    if (e.key === "ArrowRight") {
      setActiveIndex((prev) => (prev === null ? 0 : (prev + 1) % images.length));
    }
    if (e.key === "ArrowLeft") {
      setActiveIndex((prev) =>
        prev === null ? 0 : (prev - 1 + images.length) % images.length
      );
    }
  });

  const isLightboxOpen = activeIndex !== null;

  useEffect(() => {
    if (!isLightboxOpen) return;
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => handleLightboxKey(e);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
    };
  }, [isLightboxOpen, lenis]);

  if (images.length === 0) return null;

  const wrapHero = (node: React.ReactNode) =>
    heroTransitionName ? (
      <ViewTransition name={heroTransitionName} share="vt-morph" default="none">
        {node}
      </ViewTransition>
    ) : (
      node
    );

  return (
    <>
      {images.length >= 3 ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden rounded-none rounded-br-[32px]">
          {wrapHero(
            <button
              type="button"
              onClick={() => setActiveIndex(0)}
              className="md:col-span-8 relative h-[280px] sm:h-[400px] lg:h-[440px] overflow-hidden bg-[var(--panel-gray)] cursor-pointer group text-left"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={images[0]}
                alt={`${hotelName} exterior view`}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </button>
          )}

          <div className="md:col-span-4 grid grid-cols-2 md:grid-cols-1 gap-3">
            {images.slice(1, 3).map((src, idx) => (
              <button
                key={src}
                type="button"
                onClick={() => setActiveIndex(idx + 1)}
                className="relative h-[160px] sm:h-[194px] lg:h-[214px] overflow-hidden bg-[var(--panel-gray)] cursor-pointer group text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${hotelName} view ${idx + 2}`}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
                {idx === 1 && images.length > 3 && (
                  <span className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-black/75 text-white text-xs font-semibold tabular-nums">
                    +{images.length - 3} more
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      ) : images.length === 2 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 overflow-hidden rounded-none rounded-br-[32px]">
          {images.map((src, idx) => {
            const tile = (
              <button
                key={src}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className="relative h-[260px] sm:h-[360px] overflow-hidden bg-[var(--panel-gray)] cursor-pointer group text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${hotelName} view ${idx + 1}`}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>
            );
            return idx === 0 ? <span key={src} className="contents">{wrapHero(tile)}</span> : tile;
          })}
        </div>
      ) : (
        wrapHero(
          <button
            type="button"
            onClick={() => setActiveIndex(0)}
            className="w-full relative h-[280px] sm:h-[400px] overflow-hidden rounded-none rounded-br-[32px] bg-[var(--panel-gray)] cursor-pointer group text-left block"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={images[0]}
              alt={hotelName}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            />
          </button>
        )
      )}

      <HotelLightboxPortal
        isMounted={isMounted}
        hotelName={hotelName}
        images={images}
        activeIndex={activeIndex}
        onChangeIndex={setActiveIndex}
        onClose={() => setActiveIndex(null)}
      />
    </>
  );
}
