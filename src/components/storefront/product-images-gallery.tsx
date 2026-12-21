"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight, Download, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import { t } from "@/i18n";

type ProductPhoto = { src: string; index: number };
type Point = { x: number; y: number };
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;

function isPublicProductMediaUrl(value: string) {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return false;
  try {
    const imageUrl = new URL(value);
    const projectUrl = new URL(configuredUrl);
    return imageUrl.origin === projectUrl.origin
      && imageUrl.pathname.startsWith("/storage/v1/object/public/product-media/")
      && !imageUrl.searchParams.has("token");
  } catch {
    return false;
  }
}

function imageEndpoint(productId: string, photoIndex: number, download = false) {
  const endpoint = `/api/product-images/${encodeURIComponent(productId)}/watermarked?index=${photoIndex}`;
  return download ? `${endpoint}&download=1` : endpoint;
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampZoom(value: number) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

export function ProductImagesGallery({ productId, title, photos }: { productId: string; title: string; photos: ProductPhoto[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedImageIndexes, setFailedImageIndexes] = useState<Set<number>>(() => new Set());
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerFailed, setViewerFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const imageStageRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const zoomRef = useRef(1);
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef({ start: { x: 0, y: 0 }, baseOffset: { x: 0, y: 0 }, startZoom: 1, pinchDistance: 0, wasPinching: false });
  const current = photos[activeIndex];
  const applyZoom = useCallback((value: number) => {
    zoomRef.current = value;
    setZoom(value);
  }, []);
  const adjustZoom = useCallback((delta: number) => {
    const nextZoom = clampZoom(zoomRef.current + delta);
    applyZoom(nextZoom);
    if (nextZoom === ZOOM_MIN) setOffset({ x: 0, y: 0 });
  }, [applyZoom]);

  useEffect(() => {
    if (!viewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (focused && !restoreFocusRef.current) restoreFocusRef.current = focused;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setViewerOpen(false);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (!photos.length) return;
        event.preventDefault();
        const isRtl = document.documentElement.dir === "rtl";
        const direction = event.key === "ArrowRight" ? (isRtl ? -1 : 1) : (isRtl ? 1 : -1);
        setActiveIndex((index) => (index + direction + photos.length) % photos.length);
        setViewerLoading(true);
        setViewerFailed(false);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        adjustZoom(0.5);
      } else if (event.key === "-") {
        event.preventDefault();
        adjustZoom(-0.5);
      } else if (event.key === "0") {
        applyZoom(1);
        setOffset({ x: 0, y: 0 });
      } else if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])");
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus();
      restoreFocusRef.current = null;
    };
  }, [adjustZoom, applyZoom, viewerOpen, photos.length]);

  if (!current) return null;

  function markImageFailed(index: number) {
    setFailedImageIndexes((previous) => new Set(previous).add(index));
  }

  function resetViewerImage() {
    applyZoom(1);
    setOffset({ x: 0, y: 0 });
    setViewerLoading(true);
    setViewerFailed(false);
  }

  function openViewer(trigger: HTMLElement) {
    restoreFocusRef.current = trigger;
    resetViewerImage();
    setViewerOpen(true);
  }

  function moveBy(direction: number) {
    if (photos.length < 2) return;
    setActiveIndex((index) => (index + direction + photos.length) % photos.length);
    resetViewerImage();
  }

  function moveTo(index: number) {
    if (index === activeIndex) return;
    setActiveIndex(index);
    resetViewerImage();
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size === 2) {
      const [first, second] = [...pointersRef.current.values()];
      gestureRef.current = { ...gestureRef.current, startZoom: zoom, pinchDistance: distance(first, second), wasPinching: true };
      return;
    }
    gestureRef.current = { start: point, baseOffset: offset, startZoom: zoom, pinchDistance: 0, wasPinching: false };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size > 1 && gestureRef.current.pinchDistance > 0) {
      const [first, second] = [...pointersRef.current.values()];
      const nextZoom = clampZoom(gestureRef.current.startZoom * distance(first, second) / gestureRef.current.pinchDistance);
      applyZoom(nextZoom);
      if (nextZoom === ZOOM_MIN) setOffset({ x: 0, y: 0 });
      return;
    }
    if (zoom > 1) {
      const stage = imageStageRef.current?.getBoundingClientRect();
      const maxX = stage ? stage.width * (zoom - 1) / 2 : Number.POSITIVE_INFINITY;
      const maxY = stage ? stage.height * (zoom - 1) / 2 : Number.POSITIVE_INFINITY;
      const x = gestureRef.current.baseOffset.x + event.clientX - gestureRef.current.start.x;
      const y = gestureRef.current.baseOffset.y + event.clientY - gestureRef.current.start.y;
      setOffset({ x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) });
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointersRef.current.has(event.pointerId)) pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const point = pointersRef.current.get(event.pointerId);
    const gesture = gestureRef.current;
    if (point && pointersRef.current.size === 1 && !gesture.wasPinching && zoom <= 1.05) {
      const horizontalDistance = point.x - gesture.start.x;
      const verticalDistance = point.y - gesture.start.y;
      if (Math.abs(horizontalDistance) > 48 && Math.abs(horizontalDistance) > Math.abs(verticalDistance)) {
        moveBy(horizontalDistance < 0 ? 1 : -1);
      }
    }
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) {
      gestureRef.current.pinchDistance = 0;
      if (pointersRef.current.size === 1) {
        const [remaining] = pointersRef.current.values();
        gestureRef.current = { start: remaining, baseOffset: offset, startZoom: zoom, pinchDistance: 0, wasPinching: true };
      }
    }
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId);
    gestureRef.current.pinchDistance = 0;
  }

  const currentImageUrl = imageEndpoint(productId, current.index);
  const currentDownloadUrl = imageEndpoint(productId, current.index, true);
  return <div className="grid content-start gap-3">
    <button type="button" onClick={(event) => openViewer(event.currentTarget)} aria-label={t("productGallery.openViewer")} className="group relative block aspect-square overflow-hidden rounded-3xl bg-[var(--surface)] text-start outline-none focus-visible:ring-4 focus-visible:ring-[var(--brand-orange)]">
      {failedImageIndexes.has(current.index)
        ? <span role="img" aria-label={t("productGallery.imageUnavailable")} className="grid h-full place-items-center p-6 text-center text-sm text-[var(--muted)]">{t("productGallery.imageUnavailable")}</span>
        : <Image src={currentImageUrl} alt={title} fill preload unoptimized sizes="(max-width:768px) 100vw,50vw" className="object-cover transition-transform duration-300 group-hover:scale-[1.02]" onError={() => markImageFailed(current.index)} />}
      <span className="absolute bottom-3 end-3 rounded-full bg-black/65 px-3 py-1.5 text-xs font-bold text-white">{t("productGallery.viewImage")}</span>
    </button>
    <a href={currentDownloadUrl} download className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-bold text-[var(--ink)] transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]"><Download size={17} />{t("common.downloadImage")}</a>
    {photos.length > 1 ? <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">{photos.map((photo, position) => {
      const directPublicImage = isPublicProductMediaUrl(photo.src);
      const thumbnailSource = directPublicImage ? photo.src : imageEndpoint(productId, photo.index);
      const selected = activeIndex === position;
      return <button type="button" key={`${photo.index}-${photo.src}`} aria-label={`${t("usedMarket.photos")} ${position + 1}`} aria-pressed={selected} onClick={(event) => { moveTo(position); openViewer(event.currentTarget); }} className={`relative aspect-square overflow-hidden rounded-xl border-2 ${selected ? "border-[var(--brand-orange)]" : "border-transparent"}`}>
        {failedImageIndexes.has(photo.index)
          ? <span className="grid h-full place-items-center px-1 text-center text-[9px] leading-3 text-[var(--muted)]">{t("productGallery.imageUnavailable")}</span>
          : <Image src={thumbnailSource} alt="" fill unoptimized={!directPublicImage} sizes="(max-width:640px) 18vw,80px" className="object-cover" onError={() => markImageFailed(photo.index)} />}
        {directPublicImage && !failedImageIndexes.has(photo.index) ? <WatermarkOverlay seed={`product-${productId}-${photo.index}`} compact /> : null}
      </button>;
    })}</div> : null}

    {viewerOpen ? <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 p-3 text-white backdrop-blur-md sm:p-5" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))", paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      <button type="button" aria-label={t("productGallery.closeViewer")} onClick={() => setViewerOpen(false)} className="absolute inset-0 z-0 cursor-default" tabIndex={-1} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`${title} · ${t("productGallery.imageViewer")}`} className="relative z-10 flex min-h-0 flex-1 flex-col">
        <header className="flex min-h-12 items-center justify-between gap-3">
          <p aria-live="polite" className="text-sm font-bold">{activeIndex + 1} / {photos.length}</p>
          <div className="flex items-center gap-2">
            <button type="button" aria-label={t("productGallery.zoomOut")} disabled={zoom <= ZOOM_MIN} onClick={() => adjustZoom(-0.5)} className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40"><ZoomOut size={20} /></button>
            <button type="button" aria-label={t("productGallery.zoomIn")} disabled={zoom >= ZOOM_MAX} onClick={() => adjustZoom(0.5)} className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40"><ZoomIn size={20} /></button>
            <button type="button" aria-label={t("productGallery.resetZoom")} disabled={zoom === ZOOM_MIN} onClick={() => { applyZoom(1); setOffset({ x: 0, y: 0 }); }} className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40"><RotateCcw size={19} /></button>
            <button ref={closeButtonRef} type="button" aria-label={t("productGallery.closeViewer")} onClick={() => setViewerOpen(false)} className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X size={22} /></button>
          </div>
        </header>

        <div ref={imageStageRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden" onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerCancel} onWheel={(event) => adjustZoom(event.deltaY < 0 ? 0.25 : -0.25)} style={{ touchAction: "none" }}>
          {photos.length > 1 ? <button type="button" aria-label={t("productGallery.previousImage")} onClick={() => moveBy(-1)} className="absolute start-1 top-1/2 z-20 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-black/55 hover:bg-black/75 sm:start-3 sm:size-14"><ChevronRight className="rotate-180 rtl:rotate-0" size={26} /></button> : null}
          {viewerLoading && !viewerFailed ? <div role="status" className="absolute z-10 grid size-12 place-items-center rounded-full bg-black/45"><span className="size-6 animate-spin rounded-full border-2 border-white/35 border-t-white" /></div> : null}
          {viewerFailed
            ? <div role="img" aria-label={t("productGallery.imageUnavailable")} className="grid h-full place-items-center text-center text-sm text-white/75">{t("productGallery.imageUnavailable")}</div>
            : <Image key={`${productId}-${current.index}`} src={currentImageUrl} alt={`${title} · ${activeIndex + 1} / ${photos.length}`} fill unoptimized sizes="100vw" draggable={false} onLoad={() => setViewerLoading(false)} onError={() => { setViewerLoading(false); setViewerFailed(true); }} className="select-none object-contain transition-transform duration-150 ease-out" style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})` }} />}
          {photos.length > 1 ? <button type="button" aria-label={t("productGallery.nextImage")} onClick={() => moveBy(1)} className="absolute end-1 top-1/2 z-20 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-black/55 hover:bg-black/75 sm:end-3 sm:size-14"><ChevronLeft className="rotate-180 rtl:rotate-0" size={26} /></button> : null}
        </div>

        <footer className="flex min-h-16 items-center justify-center gap-3 pt-2">
          {photos.length > 1 ? <div role="group" className="flex max-w-full gap-2 overflow-x-auto px-1 py-1" aria-label={t("usedMarket.photos")}>{photos.map((photo, position) => {
            const directPublicImage = isPublicProductMediaUrl(photo.src);
            const thumbnailSource = directPublicImage ? photo.src : imageEndpoint(productId, photo.index);
            return <button type="button" key={`${photo.index}-${photo.src}-viewer`} onClick={() => moveTo(position)} aria-label={`${t("usedMarket.photos")} ${position + 1}`} aria-pressed={position === activeIndex} className={`relative size-14 shrink-0 overflow-hidden rounded-lg border-2 ${position === activeIndex ? "border-[var(--brand-orange)]" : "border-white/20"}`}>
              {failedImageIndexes.has(photo.index) ? <span className="grid h-full place-items-center px-1 text-center text-[9px] leading-3 text-white/75">{t("productGallery.imageUnavailable")}</span> : <Image src={thumbnailSource} alt="" fill unoptimized={!directPublicImage} sizes="56px" className="object-cover" onError={() => markImageFailed(photo.index)} />}
              {directPublicImage ? <WatermarkOverlay seed={`product-${productId}-${photo.index}`} compact /> : null}
            </button>;
          })}</div> : null}
          <span aria-live="polite" className="sr-only">{t("productGallery.zoomLevel", { values: { percent: Math.round(zoom * 100) } })}</span>
        </footer>
      </div>
    </div> : null}
  </div>;
}
