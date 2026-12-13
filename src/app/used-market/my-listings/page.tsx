import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { CalendarDays, Eye, MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { formatCurrency, t } from "@/i18n";
import { conditionLabel, listingStatus, listingStatusLabel, signUsedListingImages, type UsedListing } from "@/lib/used-market";
import { deleteOwnerListing, updateOwnerListingStatus } from "@/app/used-market/actions";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "إعلاناتي", robots: { index: false, follow: false } };

export default async function MyUsedListingsPage({ searchParams }: { searchParams: Promise<{ updated?: string; saved?: string; deleted?: string; error?: string }> }) {
  const { db, user } = await requireUser("/used-market/my-listings");
  const params = await searchParams;
  const { data, error } = await db.from("used_listings").select("id,owner_id,category_id,title,description,price,condition,brand,model,location,contact_method,status,rejection_reason,featured,view_count,published_at,expires_at,created_at,updated_at,category:used_listing_categories(id,name,slug),images:used_listing_images(id,storage_path,is_primary,sort_order)").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(100);
  const listings = await Promise.all((data ?? []).map(async (listing) => ({ ...listing, images: await signUsedListingImages(db, listing.images || []) } as UsedListing)));
  return <main dir="rtl" className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><Link href="/used-market" className="text-xs font-bold text-[var(--brand-orange)]">{t("usedMarket.title")}</Link><h1 className="mt-2 text-2xl font-black sm:text-3xl">{t("usedMarket.myListings")}</h1><p className="mt-2 text-sm text-[var(--muted)]">{t("usedMarket.description")}</p></div><Link href="/used-market/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white"><Plus size={17} />{t("usedMarket.createListing")}</Link></div>
    {params.error || error ? <p role="alert" className="mt-5 rounded-xl bg-orange-50 p-3 text-sm text-[#9a5811]">{t("errors.operationFailed")}</p> : null}
    {params.updated || params.saved || params.deleted ? <p role="status" className="mt-5 rounded-xl bg-[#f1f6e6] p-3 text-sm text-[#526d25]">{t("common.saved")}</p> : null}
    {listings.length ? <div className="mt-6 grid gap-4">{listings.map((listing) => {
      const status = listingStatus(listing);
      const photo = listing.images?.find((image) => image.is_primary) ?? listing.images?.[0];
      return <article key={listing.id} className="grid gap-4 rounded-3xl border border-[var(--line)] bg-white p-4 shadow-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
        <Link href={listing.status === "published" && status !== "expired" ? `/used-market/${listing.id}` : `/used-market/${listing.id}/edit`} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[var(--surface)] sm:aspect-square">{photo?.signedUrl ? <><Image src={photo.signedUrl} alt={listing.title} fill unoptimized sizes="(max-width:640px) 100vw,144px" className="object-cover" /><WatermarkOverlay seed={`used-${listing.id}-${photo?.id ?? photo?.storage_path ?? ""}`} /></> : <span className="grid h-full place-items-center text-xs text-[var(--muted)]">{t("usedMarket.photos")}</span>}</Link>
        <div className="min-w-0"><div className="flex flex-wrap items-start justify-between gap-3"><div><Link href={`/used-market/${listing.id}/edit`} className="font-extrabold hover:text-[var(--brand-orange)]">{listing.title}</Link><p className="mt-1 text-lg font-black text-[var(--brand-orange)]">{formatCurrency(Number(listing.price), "EGP")}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${status === "published" ? "bg-[#edf5db] text-[#5d7c2a]" : status === "rejected" ? "bg-red-50 text-red-700" : "bg-[var(--surface)] text-[var(--muted)]"}`}>{listingStatusLabel(status)}</span></div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--muted)]"><span>{conditionLabel(listing.condition)}</span><span className="inline-flex items-center gap-1"><Eye size={14} />{listing.view_count} {t("usedMarket.views")}</span><span className="inline-flex items-center gap-1"><CalendarDays size={14} />{new Date(listing.created_at).toLocaleDateString("ar-EG")}</span><span className="inline-flex items-center gap-1"><MessageCircle size={14} /><Link href={`/used-market/inquiries?listing=${listing.id}`} className="underline">{t("usedMarket.inquiries")}</Link></span></div>
          {listing.rejection_reason ? <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-800"><strong>{t("usedMarket.rejectionReason")}: </strong>{listing.rejection_reason}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {status !== "sold" ? <Link href={`/used-market/${listing.id}/edit`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 text-xs font-bold"><Pencil size={14} />{t("usedMarket.edit")}</Link> : null}
            {status === "published" ? <form action={updateOwnerListingStatus}><input type="hidden" name="listing_id" value={listing.id} /><input type="hidden" name="status" value="paused" /><button className="min-h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-bold">{t("usedMarket.pause")}</button></form> : null}
            {["paused", "rejected", "suspended", "expired"].includes(status) ? <form action={updateOwnerListingStatus}><input type="hidden" name="listing_id" value={listing.id} /><input type="hidden" name="status" value="pending" /><button className="min-h-9 rounded-lg border border-[#dce9c2] bg-[#f7faef] px-3 text-xs font-bold text-[#526d25]">{t("usedMarket.resume")}</button></form> : null}
            {["published", "paused", "pending"].includes(status) ? <form action={updateOwnerListingStatus}><input type="hidden" name="listing_id" value={listing.id} /><input type="hidden" name="status" value="sold" /><button className="min-h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-bold">{t("usedMarket.markSold")}</button></form> : null}
            <form action={deleteOwnerListing}><input type="hidden" name="listing_id" value={listing.id} /><button className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-100 px-3 text-xs font-bold text-red-700"><Trash2 size={14} />{t("usedMarket.delete")}</button></form>
          </div>
        </div>
      </article>;
    })}</div> : <div className="mt-6 rounded-3xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center"><p className="font-bold">{t("usedMarket.noListings")}</p><Link href="/used-market/new" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">{t("usedMarket.createListing")}</Link></div>}
  </main>;
}
