import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Search, ShieldCheck, Tag } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/i18n";
import { localized } from "@/lib/marketplace";
import type { UsedListing } from "@/lib/used-market";
import { UsedListingCard } from "@/components/used-market/listing-card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "سوق المستعمل", description: "اشترِ وبع المنتجات الشخصية المستعملة بأمان بين مستخدمي متجرك.", alternates: { canonical: "/used-market" } };

type SearchParams = Promise<{ q?: string; category?: string; condition?: string; min?: string; max?: string; sort?: string }>;

export default async function UsedMarketPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const queryText = (params.q || "").trim().replace(/[%_,()[\].]/g, "").slice(0, 100);
  const categoryId = /^[0-9a-f-]{36}$/i.test(params.category || "") ? params.category! : "";
  const conditions = ["like_new", "very_good", "good", "needs_repair", "new"];
  const condition = conditions.includes(params.condition || "") ? params.condition! : "";
  const min = Number(params.min);
  const max = Number(params.max);
  const hasFilters = Boolean(categoryId || condition || (Number.isFinite(min) && min > 0) || (Number.isFinite(max) && max > 0) || (params.sort && params.sort !== "newest"));
  const sort = ["newest", "price_asc", "price_desc"].includes(params.sort || "") ? params.sort! : "newest";
  const db = await createClient();
  const [{ data: categories, error: categoriesError }, { data: featuredRows, error: featuredError }, { data: listingRows, error: listingsError }] = await Promise.all([
    db.from("used_listing_categories").select("id,name,slug").eq("is_active", true).order("sort_order").order("name"),
    buildQuery(db, { queryText, categoryId, condition, min, max, sort }).eq("featured", true).order("created_at", { ascending: false }).limit(4),
    buildQuery(db, { queryText, categoryId, condition, min, max, sort }).eq("featured", false).limit(36),
  ]);
  const allListingRows = [...(featuredRows ?? []), ...(listingRows ?? [])];
  const allImagePaths = [...new Set(allListingRows.flatMap((listing) => (listing.images || []).map((image: { storage_path: string }) => image.storage_path)))];
  const { data: signedImages } = allImagePaths.length
    ? await db.storage.from("used-listings").createSignedUrls(allImagePaths, 900)
    : { data: [] };
  const signedByPath = new Map((signedImages ?? []).filter((image) => image.signedUrl).map((image) => [image.path, image.signedUrl!]));
  const withSignedImages = (listing: { images?: { signedUrl?: string; storage_path: string }[] }) => ({
    ...listing,
    images: (listing.images || []).map((image) => ({ ...image, signedUrl: signedByPath.get(image.storage_path) })),
  });
  const featured = (featuredRows ?? []).map((listing) => withSignedImages(listing) as UsedListing);
  const latest = (listingRows ?? []).map((listing) => withSignedImages(listing) as UsedListing);
  const failed = Boolean(categoriesError || featuredError || listingsError);
  return <main dir="rtl" className="mx-auto max-w-7xl px-3 pb-8 pt-4 sm:px-6 sm:pb-12 sm:pt-6 lg:px-8">
    <section className="relative isolate overflow-hidden rounded-2xl border border-[#f0e2d0] bg-gradient-to-br from-[#fff7ec] via-white to-[#f1f6e6] p-4 shadow-sm sm:rounded-[2rem] sm:px-9 sm:py-11 lg:px-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-[#f7941d]/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 right-1/3 h-60 w-60 rounded-full bg-[#9acb35]/10 blur-3xl" />
      <div className="relative z-10 max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#e4edcf] bg-white/80 px-3 py-1.5 text-xs font-extrabold text-[#64852b]"><span className="h-2 w-2 rounded-full bg-[var(--brand-green)]" />{t("usedMarket.title")}</span>
        <h1 className="mt-3 text-2xl font-black leading-tight tracking-tight sm:mt-4 sm:text-4xl lg:text-5xl">{t("usedMarket.tagline")}</h1>
        <p className="mt-2 max-w-2xl text-xs leading-6 text-[var(--muted)] sm:mt-4 sm:text-base sm:leading-7">{t("usedMarket.description")}</p>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
          <Link href="/used-market/new" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#f7941d]/20 transition hover:-translate-y-0.5 sm:min-h-12 sm:px-5 sm:py-3 sm:text-sm">{t("usedMarket.createListing")}<ArrowLeft size={16} /></Link>
          <Link href="/used-market/my-listings" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-white/85 px-4 py-2.5 text-xs font-extrabold transition hover:border-[var(--brand-green)] sm:min-h-12 sm:px-5 sm:py-3 sm:text-sm"><BadgeCheck size={16} className="text-[#749a37]" />{t("usedMarket.myListings")}</Link>
        </div>
        <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-[var(--muted)]"><span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-[#749a37]" />{t("usedMarket.safeContact")}</span><span className="inline-flex items-center gap-1.5"><Tag size={15} className="text-[var(--brand-orange)]" />{t("usedMarket.browse")}</span></div>
      </div>
    </section>

    <form action="/used-market" method="get" role="search" className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-2.5 shadow-sm sm:mt-6 sm:rounded-3xl sm:p-4">
      <div className="flex gap-2"><label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 sm:min-h-12"><Search size={16} className="shrink-0 text-[var(--muted)]" /><input name="q" defaultValue={params.q} placeholder={t("usedMarket.searchPlaceholder")} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><button className="min-h-11 shrink-0 rounded-xl bg-[var(--brand-orange)] px-4 text-xs font-extrabold text-white sm:min-h-12 sm:px-6 sm:text-sm">{t("usedMarket.search")}</button></div>
      <details open={hasFilters || undefined} className="group mt-2 border-t border-[var(--line)] pt-2 sm:mt-3 sm:pt-3"><summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-[var(--muted)] marker:hidden"><span>{t("usedMarket.filterOptions")}</span><span className="rounded-full bg-[var(--surface)] px-2.5 py-1">{t("common.filter")}</span></summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <select name="category" defaultValue={categoryId} aria-label={t("usedMarket.category")} className="min-h-10 min-w-0 rounded-xl border border-[var(--line)] bg-white px-2 text-xs sm:min-h-11 sm:px-3 sm:text-sm"><option value="">{t("usedMarket.allCategories")}</option>{(categories ?? []).map((category) => <option key={category.id} value={category.id}>{localized(category.name)}</option>)}</select>
          <select name="condition" defaultValue={condition} aria-label={t("usedMarket.condition")} className="min-h-10 min-w-0 rounded-xl border border-[var(--line)] bg-white px-2 text-xs sm:min-h-11 sm:px-3 sm:text-sm"><option value="">{t("usedMarket.allConditions")}</option><option value="like_new">{t("usedMarket.conditionLikeNew")}</option><option value="very_good">{t("usedMarket.conditionVeryGood")}</option><option value="good">{t("usedMarket.conditionGood")}</option><option value="needs_repair">{t("usedMarket.conditionNeedsRepair")}</option><option value="new">{t("usedMarket.conditionNew")}</option></select>
          <select name="sort" defaultValue={sort} aria-label={t("usedMarket.sort")} className="min-h-10 min-w-0 rounded-xl border border-[var(--line)] bg-white px-2 text-xs sm:min-h-11 sm:px-3 sm:text-sm"><option value="newest">{t("usedMarket.newest")}</option><option value="price_asc">{t("usedMarket.priceLow")}</option><option value="price_desc">{t("usedMarket.priceHigh")}</option></select>
          <input aria-label={t("usedMarket.priceFrom")} name="min" type="number" min="0" step="1" defaultValue={params.min} placeholder={t("usedMarket.priceFrom")} className="min-h-10 min-w-0 rounded-xl border border-[var(--line)] px-2 text-xs sm:min-h-11 sm:px-3 sm:text-sm" />
          <input aria-label={t("usedMarket.priceTo")} name="max" type="number" min="0" step="1" defaultValue={params.max} placeholder={t("usedMarket.priceTo")} className="min-h-10 min-w-0 rounded-xl border border-[var(--line)] px-2 text-xs sm:min-h-11 sm:px-3 sm:text-sm" />
          {hasFilters || queryText ? <Link href="/used-market" className="col-span-2 inline-flex min-h-9 items-center justify-center text-xs font-bold text-[var(--muted)] underline underline-offset-4 sm:col-span-3 lg:col-span-5">{t("usedMarket.clearFilters")}</Link> : null}
        </div>
      </details>
    </form>

    {failed ? <p role="status" className="mt-6 rounded-2xl bg-orange-50 p-4 text-sm text-[#9a5811]">{t("errors.operationFailed")}</p> : null}
    {featured.length ? <section className="mt-6 sm:mt-9"><div className="mb-3 flex items-end justify-between sm:mb-4"><div><p className="text-[10px] font-bold text-[#749a37] sm:text-xs">{t("usedMarket.title")}</p><h2 className="mt-1 text-lg font-black sm:text-2xl">{t("usedMarket.featured")}</h2></div><span className="rounded-full bg-[#fff1df] px-2.5 py-1 text-[10px] font-bold text-[#9a5811]">{featured.length}</span></div><div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">{featured.map((listing) => <UsedListingCard key={listing.id} listing={listing} />)}</div></section> : null}
    <section className="mt-6 sm:mt-9"><div className="mb-3 flex items-end justify-between sm:mb-4"><div><p className="text-[10px] font-bold text-[#749a37] sm:text-xs">{t("usedMarket.browse")}</p><h2 className="mt-1 text-lg font-black sm:text-2xl">{t("usedMarket.latest")}</h2></div></div>
      {latest.length ? <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">{latest.map((listing) => <UsedListingCard key={listing.id} listing={listing} />)}</div> : <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-4 py-8 text-center sm:rounded-3xl sm:px-6 sm:py-12"><p className="text-sm font-bold">{t("usedMarket.noListings")}</p><p className="mt-2 text-xs text-[var(--muted)] sm:text-sm">{t("usedMarket.addFirst")}</p></div>}
    </section>
  </main>;
}

function buildQuery(db: Awaited<ReturnType<typeof createClient>>, filters: { queryText: string; categoryId: string; condition: string; min: number; max: number; sort: string }) {
  let query = db.from("used_listings").select("id,category_id,title,description,price,condition,brand,model,location,status,featured,view_count,expires_at,created_at,category:used_listing_categories(id,name,slug),images:used_listing_images(id,storage_path,is_primary,sort_order)")
    .eq("status", "published").gt("expires_at", new Date().toISOString()).limit(36);
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.condition) query = query.eq("condition", filters.condition);
  if (Number.isFinite(filters.min) && filters.min > 0) query = query.gte("price", filters.min);
  if (Number.isFinite(filters.max) && filters.max > 0) query = query.lte("price", filters.max);
  if (filters.queryText) query = query.ilike("title", `%${filters.queryText}%`);
  if (filters.sort === "price_asc") query = query.order("price", { ascending: true });
  else if (filters.sort === "price_desc") query = query.order("price", { ascending: false });
  else query = query.order("created_at", { ascending: false });
  return query;
}
