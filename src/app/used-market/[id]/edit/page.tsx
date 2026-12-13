import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { t } from "@/i18n";
import { signUsedListingImages, type UsedListing } from "@/lib/used-market";
import { ListingComposer } from "@/components/used-market/listing-composer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تعديل الإعلان", robots: { index: false, follow: false } };

export default async function EditUsedListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await requireUser(`/used-market/${id}/edit`);
  const [listingResult, { data: categories }] = await Promise.all([
    db.from("used_listings").select("id,owner_id,title,description,category_id,price,contact_phone,condition,brand,model,location,status").eq("id", id).eq("owner_id", user.id).maybeSingle(),
    db.from("used_listing_categories").select("id,name").eq("is_active", true).order("sort_order"),
  ]);
  // Older deployments may have the marketplace table but not the contact migration yet.
  // Keep the owner's listing editable instead of turning a missing optional column into a 404.
  const listingResultFallback = listingResult.error?.code === "42703"
    ? await db.from("used_listings").select("id,owner_id,title,description,category_id,price,condition,brand,model,location,status").eq("id", id).eq("owner_id", user.id).maybeSingle()
    : listingResult;
  const requestedPhone = (listingResult.data as { contact_phone?: unknown } | null)?.contact_phone;
  const listing = listingResultFallback.data
    ? { ...listingResultFallback.data, contact_phone: typeof requestedPhone === "string" ? requestedPhone : "" }
    : null;
  if (!listing || listing.status === "sold" || !categories?.length) notFound();
  const { data: rawImages } = await db.from("used_listing_images").select("id,storage_path,is_primary,sort_order").eq("listing_id", id).order("sort_order");
  const images = await signUsedListingImages(db, (rawImages ?? []) as UsedListing["images"]);
  return <main dir="rtl" className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    <h1 className="mb-5 text-2xl font-black">{t("usedMarket.edit")}</h1>
    <ListingComposer listing={listing} categories={categories} images={images} />
    <p className="mt-4 rounded-2xl bg-[#f7faef] p-4 text-sm leading-6 text-[var(--muted)]">{t("usedMarket.requiredFields")}</p>
  </main>;
}
