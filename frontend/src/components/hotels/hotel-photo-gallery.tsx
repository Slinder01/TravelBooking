"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore, ViewTransition } from "react";
import { createPortal } from "react-dom";
import { useLenis } from "lenis/react";
import { AnimatePresence, m } from "motion/react";
import {
  CaretLeftIcon,
  CaretRightIcon,
  CloseIcon,
  GalleryIcon,
  MaximizeIcon,
} from "@/components/ui/icons";

const emptySubscribe = () => () => {};

export function PhotoLightboxModal({
  title,
  images,
  activeIndex,
  onChangeIndex,
  onClose,
}: {
  title: string;
  images: string[];
  activeIndex: number | null;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
}) {
  const lenis = useLenis();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const isOpen = activeIndex !== null && images.length > 0;

  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (images.length <= 1 || activeIndex === null) return;
    if (e.key === "ArrowRight") {
      onChangeIndex((activeIndex + 1) % images.length);
    }
    if (e.key === "ArrowLeft") {
      onChangeIndex((activeIndex - 1 + images.length) % images.length);
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => handleKey(e);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      lenis?.start();
    };
  }, [isOpen, lenis]);

  if (!isMounted || typeof document === "undefined") return null;

  const safeIndex =
    activeIndex !== null && images.length > 0
      ? ((activeIndex % images.length) + images.length) % images.length
      : null;

  return createPortal(
    <AnimatePresence>
      {safeIndex !== null && (
        <m.div
          key="photo-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photo viewer`}
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] bg-black/88 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <m.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full flex flex-col items-center gap-4"
          >
            <div className="w-full flex items-center justify-between gap-4 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <GalleryIcon className="w-4 h-4 text-white/75 shrink-0" />
                <span className="text-sm font-semibold truncate">{title}</span>
                {images.length > 1 && (
                  <span className="text-xs font-medium text-white/65 tabular-nums shrink-0">
                    {safeIndex + 1} / {images.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close photo viewer"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-90 shrink-0"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="relative w-full aspect-[16/10] max-h-[72vh] bg-black overflow-hidden rounded-none rounded-br-[24px] border border-white/10">
              <AnimatePresence mode="wait" initial={false}>
                <m.img
                  key={images[safeIndex]}
                  src={images[safeIndex]}
                  alt={`${title} photo ${safeIndex + 1}`}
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
                    onClick={() => onChangeIndex((safeIndex - 1 + images.length) % images.length)}
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-90"
                  >
                    <CaretLeftIcon className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((safeIndex + 1) % images.length)}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-90"
                  >
                    <CaretRightIcon className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-1">
                {images.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => onChangeIndex(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    aria-current={idx === safeIndex ? "true" : undefined}
                    className={`relative w-16 h-11 overflow-hidden border transition-all cursor-pointer shrink-0 ${
                      idx === safeIndex
                        ? "border-white opacity-100 scale-105"
                        : "border-white/25 opacity-55 hover:opacity-90"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${title} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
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
        <div className="relative grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden rounded-none rounded-br-[32px]">
          {wrapHero(
            <button
              type="button"
              onClick={() => setActiveIndex(0)}
              aria-label={`Open ${hotelName} exterior photo`}
              className="md:col-span-8 relative h-[280px] sm:h-[400px] lg:h-[440px] overflow-hidden bg-[var(--panel-gray)] cursor-pointer group text-left"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={images[0]}
                alt={`${hotelName} exterior view`}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <span className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm text-white text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                <MaximizeIcon className="w-3.5 h-3.5" />
                <span>Inspect photo</span>
              </span>
            </button>
          )}

          <div className="md:col-span-4 grid grid-cols-2 md:grid-cols-1 gap-3">
            {images.slice(1, 3).map((src, idx) => (
              <button
                key={src}
                type="button"
                onClick={() => setActiveIndex(idx + 1)}
                aria-label={`Open ${hotelName} photo ${idx + 2}`}
                className="relative h-[160px] sm:h-[194px] lg:h-[214px] overflow-hidden bg-[var(--panel-gray)] cursor-pointer group text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${hotelName} view ${idx + 2}`}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setActiveIndex(0)}
            className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[var(--ink)] border border-[var(--rule)] shadow-[0_8px_24px_rgba(0,13,16,0.18)] text-xs font-bold cursor-pointer transition-[transform,background-color] duration-150 active:scale-95 tabular-nums"
          >
            <GalleryIcon className="w-4 h-4 text-[var(--ink)]" />
            <span>View all {images.length} photos</span>
          </button>
        </div>
      ) : images.length === 2 ? (
        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-3 overflow-hidden rounded-none rounded-br-[32px]">
          {images.map((src, idx) => {
            const tile = (
              <button
                key={src}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Open ${hotelName} photo ${idx + 1}`}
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
          <button
            type="button"
            onClick={() => setActiveIndex(0)}
            className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[var(--ink)] border border-[var(--rule)] shadow-[0_8px_24px_rgba(0,13,16,0.18)] text-xs font-bold cursor-pointer transition-[transform,background-color] duration-150 active:scale-95 tabular-nums"
          >
            <GalleryIcon className="w-4 h-4 text-[var(--ink)]" />
            <span>View all {images.length} photos</span>
          </button>
        </div>
      ) : (
        wrapHero(
          <button
            type="button"
            onClick={() => setActiveIndex(0)}
            aria-label={`Open ${hotelName} photo`}
            className="w-full relative h-[280px] sm:h-[400px] overflow-hidden rounded-none rounded-br-[32px] bg-[var(--panel-gray)] cursor-pointer group text-left block"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={images[0]}
              alt={hotelName}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            />
            <span className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 text-[var(--ink)] border border-[var(--rule)] shadow-[0_8px_24px_rgba(0,13,16,0.18)] text-xs font-bold">
              <MaximizeIcon className="w-4 h-4 text-[var(--ink)]" />
              <span>View photo</span>
            </span>
          </button>
        )
      )}

      <PhotoLightboxModal
        title={hotelName}
        images={images}
        activeIndex={activeIndex}
        onChangeIndex={setActiveIndex}
        onClose={() => setActiveIndex(null)}
      />
    </>
  );
}
