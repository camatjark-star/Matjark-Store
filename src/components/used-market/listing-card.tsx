import Link from "next/link";
import Image from "next/image";
import { MapPin, Sparkles } from "lucide-react";
import { formatCurrency, t } from "@/i18n";
import { localized } from "@/lib/marketplace";
import { conditionLabel, listingCategory, type UsedListing } from "@/lib/used-market";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";

export function UsedListingCard({ listing }: { listing: UsedListing }) {
  const photo = listing.images?.find((image) => image.is_primary) ?? listing.images?.[0];
  const category = listingCategory(listing);
  return <Link href={`/used-market/${listing.id}`} className="group min-w-0 overflow-hidden rounded-2xl border border-[var(--line)] bg-white transition duration-200 hover:-translate-y-1 hover:border-[#f3cb9d] hover:shadow-xl hover:shadow-[#282a2d]/[0.07] sm:rounded-3xl">
    <div className="relative aspect-[4/3] overflow-hidden bg-[var(--surface)]">
      {photo?.signedUrl ? <><Image src={photo.signedUrl} alt={listing.title} fill unoptimized sizes="(max-width:640px) 48vw,320px" className="object-cover transition duration-300 group-hover:scale-[1.03]" /><WatermarkOverlay seed={`used-${listing.id}-${photo.id ?? photo.storage_path}`} /></> : <div className="grid h-full place-items-center text-xs text-[var(--muted)] sm:text-sm">{t("usedMarket.photos")}</div>}
      {listing.featured ? <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#282a2d]/85 px-2 py-1 text-[9px] font-extrabold text-white sm:right-3 sm:top-3 sm:px-2.5 sm:text-[10px]"><Sparkles size={11} />{t("usedMarket.featured")}</span> : null}
      <span className="absolute bottom-2 right-2 max-w-[85%] truncate rounded-full bg-white/95 px-2 py-1 text-[9px] font-bold sm:bottom-3 sm:right-3 sm:px-2.5 sm:text-[10px]">{conditionLabel(listing.condition)}</span>
    </div>
    <div className="min-w-0 p-2.5 sm:p-4">
      <p className="line-clamp-2 min-h-9 text-xs font-extrabold leading-5 transition group-hover:text-[var(--brand-orange)] sm:min-h-0 sm:line-clamp-1 sm:text-sm">{listing.title}</p>
      <p className="mt-1.5 text-base font-black text-[var(--brand-orange)] sm:mt-2 sm:text-xl">{formatCurrency(Number(listing.price), "EGP")}</p>
      <div className="mt-2 flex min-h-4 min-w-0 items-center justify-between gap-1.5 text-[10px] text-[var(--muted)] sm:mt-3 sm:min-h-5 sm:gap-2 sm:text-xs"><span className="truncate">{category?.name ? localized(category.name) : t("usedMarket.category")}</span>{listing.location ? <span className="flex min-w-0 shrink-0 items-center gap-1"><MapPin size={11} className="shrink-0 sm:size-[13px]" /><span className="max-w-16 truncate sm:max-w-28">{listing.location}</span></span> : null}</div>
    </div>
  </Link>;
}
