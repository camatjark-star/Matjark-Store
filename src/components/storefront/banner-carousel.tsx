"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import type { Banner } from "@/lib/marketplace";
import { localized, safeRemoteImage } from "@/lib/marketplace";

export function BannerCarousel({ banners: inputBanners }: { banners: Banner[] }) {
  const banners = inputBanners.filter(banner => safeRemoteImage(banner.image_desktop));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStart = useRef<number | null>(null);
  const activeBanner = banners[index];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (banners.length < 2 || paused || hovered || reducedMotion) return;
    const duration = Math.max(3, Math.min(30, Number(activeBanner?.display_duration_seconds) || 6));
    const timer = window.setTimeout(() => setIndex(current => (current + 1) % banners.length), duration * 1000);
    return () => window.clearTimeout(timer);
  }, [activeBanner, banners.length, hovered, index, paused, reducedMotion]);

  if (!activeBanner) return null;
  const desktop = safeRemoteImage(activeBanner.image_desktop)!;
  const mobile = safeRemoteImage(activeBanner.image_mobile);
  const targetUrl = activeBanner.target_url?.startsWith("/") && !activeBanner.target_url.startsWith("//") && !activeBanner.target_url.startsWith("/\\") ? activeBanner.target_url : null;
  const sizes = "(max-width: 640px) calc(100vw - 2rem), (max-width: 1280px) calc(100vw - 2rem), 1216px";
  const mobileProps = mobile ? getImageProps({ src: mobile, alt: "", width: 1600, height: 1000, sizes }).props : null;
  const image = <picture key={activeBanner.id} className="absolute inset-0 block" onTouchStart={event => { touchStart.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={event => { if (touchStart.current === null || banners.length < 2) return; const delta = event.changedTouches[0].clientX - touchStart.current; if (Math.abs(delta) > 48) setIndex(current => (current + (delta > 0 ? -1 : 1) + banners.length) % banners.length); touchStart.current = null; }}>
    {mobileProps ? <source media="(max-width: 639px)" srcSet={mobileProps.srcSet} sizes={mobileProps.sizes}/> : null}
    {/* Image supplies Next's optimized desktop fallback; picture selects its mobile derivative on narrow viewports. */}
    <Image src={desktop} alt={localized(activeBanner.title)} fill sizes={sizes} loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} className="banner-carousel-image object-cover"/>
  </picture>;

  return <section className="mx-auto mt-5 max-w-7xl px-4 md:mt-8 lg:px-8" aria-label="عروض المتجر" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
    <div className="relative aspect-[1.35/1] w-full overflow-hidden rounded-3xl bg-[var(--surface-2)] sm:aspect-[2.8/1]">
      {targetUrl ? <Link href={targetUrl} aria-label={localized(activeBanner.title)} className="absolute inset-0">{image}</Link> : image}
      {banners.length > 1 ? <div className="absolute bottom-3 left-3 flex items-center gap-1.5 sm:bottom-5 sm:left-5" dir="ltr">
        <button type="button" aria-label="الشريحة السابقة" onClick={() => setIndex(current => (current - 1 + banners.length) % banners.length)} className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-gray-900 shadow"><ArrowRight size={17}/></button>
        {banners.map((banner, itemIndex) => <button type="button" aria-label={`الشريحة ${itemIndex + 1}`} aria-current={itemIndex === index ? "true" : undefined} key={banner.id} onClick={() => setIndex(itemIndex)} className={`h-2 rounded-full transition-[width] ${itemIndex === index ? "w-6 bg-[var(--brand-orange)]" : "w-2 bg-white"}`}/>) }
        <button type="button" aria-label="الشريحة التالية" onClick={() => setIndex(current => (current + 1) % banners.length)} className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-gray-900 shadow"><ArrowLeft size={17}/></button>
        {!reducedMotion ? <button type="button" aria-label={paused ? "تشغيل التبديل التلقائي" : "إيقاف التبديل التلقائي"} onClick={() => setPaused(value => !value)} className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-gray-900 shadow">{paused ? <Play size={15}/> : <Pause size={15}/>}</button> : null}
      </div> : null}
    </div>
  </section>;
}
