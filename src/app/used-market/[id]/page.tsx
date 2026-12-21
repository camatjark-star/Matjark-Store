import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, MapPin, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, t } from "@/i18n";
import { localized } from "@/lib/marketplace";
import { conditionLabel, listingCategory, listingStatus, signUsedListingImages, type UsedListing } from "@/lib/used-market";
import { ListingGallery } from "@/components/used-market/listing-gallery";
import { InquiryForm, ReportForm } from "@/components/used-market/inquiry-form";
import { SITE_ORIGIN } from "@/lib/site";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const db = await createClient();
  const { data } = await db.from("used_listings").select("title,description").eq("id", id).eq("status", "published").maybeSingle();
  return data
    ? { title: data.title, description: data.description.slice(0, 160), alternates: { canonical: `/used-market/${encodeURIComponent(id)}` }, openGraph: { type: "website", title: data.title, description: data.description.slice(0, 160) } }
    : { title: t("usedMarket.title"), robots: { index: false, follow: false } };
}

export default async function UsedListingDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const [{ data: auth }, listingResult] = await Promise.all([
    db.auth.getUser(),
    db.from("used_listings").select("id,owner_id,category_id,title,description,price,condition,brand,model,location,contact_method,status,rejection_reason,featured,view_count,published_at,expires_at,created_at").eq("id", id).maybeSingle(),
  ]);
  const user = auth.user;
  if (listingResult.error) {
    console.error("Used listing details query failed", { code: listingResult.error.code, message: listingResult.error.message });
    return <main dir="rtl" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8"><p role="alert" className="rounded-2xl bg-orange-50 p-5 text-sm text-[#9a5811]">{t("errors.operationFailed")}</p><Link href="/used-market" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[var(--brand-orange)]"><ArrowRight size={17} />{t("usedMarket.title")}</Link></main>;
  }
  const listingData = listingResult.data;
  if (!listingData) notFound();
  const [{ data: category, error: categoryError }, { data: listingImages, error: imagesError }, { data: contact, error: contactError }] = await Promise.all([
    db.from("used_listing_categories").select("id,name,slug").eq("id", listingData.category_id).maybeSingle(),
    db.from("used_listing_images").select("id,storage_path,is_primary,sort_order").eq("listing_id", id).order("is_primary", { ascending: false }).order("sort_order", { ascending: true }),
    db.from("used_listings").select("contact_phone").eq("id", id).maybeSingle(),
  ]);
  if (categoryError) console.warn("Used listing category could not be loaded", categoryError.code);
  if (imagesError) console.warn("Used listing images could not be loaded", imagesError.code);
  if (contactError) console.warn("Used listing contact could not be loaded", contactError.code);
  const listing = {
    ...listingData,
    contact_phone: contact?.contact_phone ?? null,
    category,
    images: listingImages ?? [],
  } as unknown as UsedListing;
  const owner = user?.id === listing.owner_id;
  const displayStatus = listingStatus(listing as UsedListing);
  const structuredListing = listing.status === "published" && displayStatus !== "expired" ? {
    "@context": "https://schema.org",
    "@type": "Product",
    name: listing.title,
    description: listing.description,
    category: listingCategory(listing as UsedListing)?.name ? localized(listingCategory(listing as UsedListing)!.name) : undefined,
    brand: listing.brand || undefined,
    model: listing.model || undefined,
    offers: { "@type": "Offer", url: `${SITE_ORIGIN}/used-market/${encodeURIComponent(listing.id)}`, priceCurrency: "EGP", price: Number(listing.price), availability: "https://schema.org/InStock" },
  } : null;
  if (listing.status === "published" && !owner) await db.rpc("record_used_listing_view", { p_listing_id: id });
  const images = await signUsedListingImages(db, (listing.images ?? []) as UsedListing["images"]);
  let sellerName: string | null = null;
  if (user && !owner && listing.status === "published") {
    const { data: seller } = await db.rpc("get_used_listing_seller", { p_listing_id: id }).maybeSingle();
    sellerName = (seller as { full_name: string | null } | null)?.full_name ?? null;
  }
  const canContact = Boolean(user && !owner && listing.status === "published" && displayStatus !== "expired");
  return <main dir="rtl" className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    {structuredListing ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredListing).replace(/</g, "\\u003c") }} /> : null}
    <Link href="/used-market" className="inline-flex items-center gap-2 text-sm font-bold text-[var(--brand-orange)]"><ArrowRight size={17} />{t("usedMarket.title")}</Link>
    {owner && displayStatus !== "published" ? <p className="mt-4 rounded-2xl bg-[#fff7ec] p-4 text-sm font-bold">{t(`usedMarket.status${displayStatus[0]?.toUpperCase()}${displayStatus.slice(1)}`)}</p> : null}
    {listing.status === "sold" ? <p className="mt-4 rounded-2xl bg-[var(--surface)] p-4 text-sm font-bold text-[var(--muted)]">{t("usedMarket.soldNotice")}</p> : null}
    <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(0,1.1fr)_minmax(20rem,.9fr)]">
      <ListingGallery images={images} title={listing.title} listingId={listing.id} />
      <section className="min-w-0">
        <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#edf5db] px-3 py-1 text-xs font-bold text-[#5d7c2a]">{conditionLabel(listing.condition)}</span><span className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold text-[var(--muted)]">{listingCategory(listing as UsedListing)?.name ? localized(listingCategory(listing as UsedListing)!.name) : t("usedMarket.category")}</span></div>
        <h1 className="mt-3 text-2xl font-black leading-tight sm:text-3xl">{listing.title}</h1>
        <p className="mt-4 text-3xl font-black text-[var(--brand-orange)]">{formatCurrency(Number(listing.price), "EGP")}</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--muted)]"><span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{new Date(listing.created_at).toLocaleDateString("ar-EG")}</span>{listing.location ? <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{listing.location}</span> : null}</div>
        <div className="mt-6 border-t border-[var(--line)] pt-5"><h2 className="font-extrabold">{t("usedMarket.descriptionLabel")}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[var(--muted)]">{listing.description}</p></div>
        {listing.brand || listing.model ? <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-[var(--surface)] p-4 text-sm"><div><dt className="text-xs text-[var(--muted)]">{t("usedMarket.brand")}</dt><dd className="mt-1 font-bold">{listing.brand || "—"}</dd></div><div><dt className="text-xs text-[var(--muted)]">{t("usedMarket.model")}</dt><dd className="mt-1 font-bold">{listing.model || "—"}</dd></div></dl> : null}
        <div className="mt-6 rounded-2xl border border-[#e4edcf] bg-[#f7faef] p-4"><div className="flex items-center gap-2 font-extrabold"><ShieldCheck size={18} className="text-[#749a37]" />{t("usedMarket.safeContact")}</div><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{user && !owner ? sellerName || t("usedMarket.sellerNameUnavailable") : t("usedMarket.contactPhoneVisibility")}</p>
          {listing.contact_phone && (owner || (listing.status === "published" && displayStatus !== "expired")) ? <div className="mt-4 rounded-xl border border-[#e4edcf] bg-white p-3"><p className="text-xs font-bold text-[var(--muted)]">{t("usedMarket.contactPhone")}</p><a href={`tel:${listing.contact_phone}`} dir="ltr" className="mt-1 inline-block text-lg font-black text-[var(--ink)]">{listing.contact_phone}</a><div className="mt-3 flex flex-wrap gap-2"><a href={`tel:${listing.contact_phone}`} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--brand-green)] px-3 text-xs font-extrabold text-[#24300e]">{t("usedMarket.callSeller")}</a><a href={`https://wa.me/${listing.contact_phone.replace("+", "")}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--line)] px-3 text-xs font-extrabold">{t("usedMarket.whatsappSeller")}</a></div></div> : null}
          {canContact ? <div className="mt-3"><InquiryForm listingId={listing.id} /></div> : !user && listing.status === "published" ? <Link href={`/login?next=${encodeURIComponent(`/used-market/${listing.id}`)}`} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">{t("usedMarket.sendInquiry")}</Link> : owner ? <Link href={`/used-market/${listing.id}/edit`} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold">{t("usedMarket.edit")}</Link> : null}
          {user && !owner && listing.status === "published" ? <ReportForm listingId={listing.id} /> : null}
        </div>
      </section>
    </div>
  </main>;
}
