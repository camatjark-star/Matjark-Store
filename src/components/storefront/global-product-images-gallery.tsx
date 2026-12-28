"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export function GlobalProductImagesGallery({ images, title }: { images: string[]; title: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    if (!viewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setViewerOpen(false);
      if (event.key === "ArrowRight") setActiveIndex((index) => (index + 1) % images.length);
      if (event.key === "ArrowLeft") setActiveIndex((index) => (index - 1 + images.length) % images.length);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [images.length, viewerOpen]);

  if (!images.length) {
    return <div className="grid aspect-square place-items-center rounded-3xl bg-[var(--surface)] text-sm text-[var(--muted)]">لا توجد صور متاحة لهذا المنتج.</div>;
  }

  const activeImage = images[activeIndex];
  const moveBy = (direction: number) => setActiveIndex((index) => (index + direction + images.length) % images.length);

  return <div className="grid content-start gap-3">
    <button type="button" onClick={() => setViewerOpen(true)} aria-label="تكبير صورة المنتج" className="group relative block aspect-square overflow-hidden rounded-3xl bg-[var(--surface)]">
      <Image src={activeImage} alt={title} fill priority unoptimized sizes="(max-width:1024px) 100vw,55vw" className="object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
    </button>
    {images.length > 1 ? <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="group" aria-label="صور المنتج">
      {images.map((image, index) => <button key={`${image}-${index}`} type="button" onClick={() => setActiveIndex(index)} aria-label={`عرض الصورة ${index + 1}`} aria-pressed={index === activeIndex} className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-[var(--surface)] ${index === activeIndex ? "border-[var(--brand-orange)]" : "border-transparent"}`}>
        <Image src={image} alt="" fill unoptimized sizes="100px" className="object-cover" />
      </button>)}
    </div> : null}
    {viewerOpen ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-3 text-white sm:p-6" role="dialog" aria-modal="true" aria-label={`صور ${title}`} onClick={() => setViewerOpen(false)}>
      <button type="button" aria-label="إغلاق عرض الصور" onClick={() => setViewerOpen(false)} className="absolute end-4 top-4 z-20 grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X size={22} /></button>
      {images.length > 1 ? <>
        <button type="button" aria-label="الصورة السابقة" onClick={(event) => { event.stopPropagation(); moveBy(-1); }} className="absolute start-3 top-1/2 z-20 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:start-6"><ChevronRight size={26} /></button>
        <button type="button" aria-label="الصورة التالية" onClick={(event) => { event.stopPropagation(); moveBy(1); }} className="absolute end-3 top-1/2 z-20 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:end-6"><ChevronLeft size={26} /></button>
      </> : null}
      <div className="relative h-full w-full max-w-6xl" onClick={(event) => event.stopPropagation()}>
        <Image key={activeImage} src={activeImage} alt={`${title} · ${activeIndex + 1}`} fill unoptimized sizes="100vw" className="object-contain" />
      </div>
      {images.length > 1 ? <span className="absolute bottom-4 rounded-full bg-black/60 px-3 py-1 text-sm" aria-live="polite">{activeIndex + 1} / {images.length}</span> : null}
    </div> : null}
  </div>;
}
