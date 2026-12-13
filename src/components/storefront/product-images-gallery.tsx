"use client";

import Image from "next/image";
import { useState } from "react";
import { Download } from "lucide-react";
import { t } from "@/i18n";

type ProductPhoto = { src: string; index: number };

export function ProductImagesGallery({ productId, title, photos }: { productId: string; title: string; photos: ProductPhoto[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = photos[activeIndex];
  if (!current) return null;

  const imageUrl = `/api/product-images/${encodeURIComponent(productId)}/watermarked?index=${current.index}`;
  const downloadUrl = `${imageUrl}&download=1`;
  return <div className="grid content-start gap-3">
    <div className="relative aspect-square overflow-hidden rounded-3xl bg-[var(--surface)]">
      <Image src={imageUrl} alt={title} fill priority unoptimized sizes="(max-width:768px) 100vw,50vw" className="object-cover" />
    </div>
    <a href={downloadUrl} download className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-bold text-[var(--ink)] transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]"><Download size={17} />{t("common.downloadImage")}</a>
    {photos.length > 1 ? <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">{photos.map((photo, position) => <button type="button" key={`${photo.index}-${photo.src}`} aria-label={`${t("usedMarket.photos")} ${position + 1}`} aria-pressed={activeIndex === position} onClick={() => setActiveIndex(position)} className={`relative aspect-square overflow-hidden rounded-xl border-2 ${activeIndex === position ? "border-[var(--brand-orange)]" : "border-transparent"}`}><Image src={`/api/product-images/${encodeURIComponent(productId)}/watermarked?index=${photo.index}`} alt="" fill unoptimized sizes="80px" className="object-cover" /></button>)}</div> : null}
  </div>;
}
