import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { t } from "@/i18n";
import { ListingComposer } from "@/components/used-market/listing-composer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "إضافة إعلان مستعمل", robots: { index: false, follow: false } };

export default async function NewUsedListingPage() {
  const { db } = await requireUser("/used-market/new");
  const { data: categories, error } = await db.from("used_listing_categories").select("id,name").eq("is_active", true).order("sort_order");
  return <main dir="rtl" className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
    <div className="mb-5"><Link href="/used-market" className="text-xs font-bold text-[var(--brand-orange)]">{t("usedMarket.title")}</Link><h1 className="mt-2 text-2xl font-black sm:text-3xl">{t("usedMarket.createListing")}</h1><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{t("usedMarket.description")}</p></div>
    {error || !categories?.length ? <p role="alert" className="rounded-2xl bg-orange-50 p-4 text-sm text-[#9a5811]">{t("errors.operationFailed")}</p> : <ListingComposer categories={categories} />}
  </main>;
}
