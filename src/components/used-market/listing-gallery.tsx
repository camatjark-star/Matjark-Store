"use client";

import { useState } from "react";
import Image from "next/image";
import { Download } from "lucide-react";
import type { UsedListingImage } from "@/lib/used-market";
import { t } from "@/i18n";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";

export function ListingGallery({ images, title, listingId }: { images: UsedListingImage[]; title: string; listingId: string }) {
  const ordered = [...images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  const [active, setActive] = useState(0);
  const current = ordered[active];
  const imageUrl = current?.id ? `/api/used-market/${encodeURIComponent(listingId)}/images/${encodeURIComponent(current.id)}/watermarked` : current?.signedUrl;
  const downloadUrl = current?.id ? `${imageUrl}&download=1` : null;
  return <div className="grid gap-3">
    <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-[var(--surface)] sm:aspect-[5/4]">{imageUrl ? <><Image src={imageUrl} alt={title} fill priority sizes="(max-width:1024px) 100vw,55vw" unoptimized className="object-cover" />{!current?.id ? <WatermarkOverlay seed={`used-${listingId}-${active}`} /> : null}</> : <div className="grid h-full place-items-center text-sm text-[var(--muted)]">{t("usedMarket.photos")}</div>}</div>
    {downloadUrl ? <a href={downloadUrl} download className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-bold transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]"><Download size={17} />{t("common.downloadImage")}</a> : null}
    {ordered.length > 1 ? <div className="grid grid-cols-5 gap-2">{ordered.map((image, index) => <button type="button" key={image.storage_path} aria-label={`${t("usedMarket.photos")} ${index + 1}`} aria-pressed={active === index} onClick={() => setActive(index)} className={`relative aspect-square overflow-hidden rounded-xl border-2 ${active === index ? "border-[var(--brand-orange)]" : "border-transparent"}`}><Image src={image.id ? `/api/used-market/${encodeURIComponent(listingId)}/images/${encodeURIComponent(image.id)}/watermarked` : image.signedUrl || "/brand/matjark-watermark.png"} alt="" fill sizes="96px" unoptimized className="object-cover" />{!image.id && image.signedUrl ? <WatermarkOverlay seed={`used-${listingId}-${image.storage_path}`} compact /> : null}</button>)}</div> : null}
  </div>;
}
