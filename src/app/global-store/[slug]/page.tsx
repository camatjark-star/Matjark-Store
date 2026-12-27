import Image from "next/image";
import Link from "next/link";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProductCard } from "@/components/storefront/product-card";
import { localized, safeRemoteImage, type Localized, type Product } from "@/lib/marketplace";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 24;
type GlobalStoreCategory = { id: string; slug: string; name: Localized; description: Localized; image_url: string | null };

function decodeRouteSlug(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const loadCategory = cache(async (slug: string) => {
  const db = await createClient();
  return db.from("categories").select("id,slug,name,description,image_url").eq("slug", slug).eq("is_active", true).maybeSingle();
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug: routeSlug } = await params;
  const { data } = await loadCategory(decodeRouteSlug(routeSlug));
  if (!data) return { title: "متجر المنتجات العالمية" };
  const category = data as unknown as GlobalStoreCategory;
  return {
    title: `منتجات عالمية - ${localized(category.name)}`,
    description: localized(category.description) || `منتجات عالمية منشورة ومتاحة في تصنيف ${localized(category.name)}.`,
    alternates: { canonical: `/global-store/${encodeURIComponent(category.slug)}` },
    openGraph: {
      type: "website",
      title: `منتجات عالمية - ${localized(category.name)}`,
      description: localized(category.description) || `منتجات عالمية في تصنيف ${localized(category.name)}.`,
      images: category.image_url ? [category.image_url] : undefined,
    },
  };
}

export default async function GlobalStorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; sort?: string; min_price?: string; max_price?: string; page?: string }>;
}) {
  const [{ slug: routeSlug }, search] = await Promise.all([params, searchParams]);
  const slug = decodeRouteSlug(routeSlug);
  const categoryResult = await loadCategory(slug);
  if (categoryResult.error) {
    console.error("Could not load global store category", getSafeErrorDetails(categoryResult.error));
    return <main dir="rtl" className="mx-auto max-w-7xl px-4 py-8"><p role="alert" className="rounded-2xl bg-orange-50 p-5 text-sm text-orange-900">تعذر تحميل المتجر العالمي الآن.</p></main>;
  }
  if (!categoryResult.data) notFound();
  const category = categoryResult.data as unknown as GlobalStoreCategory;
  const query = (search.q || "").trim().replace(/[%_,()[\]."'\\*]/g, " ").slice(0, 80);
  const sort = search.sort === "price" ? "price" : "newest";
  const minimumPrice = parsePrice(search.min_price);
  const maximumPrice = parsePrice(search.max_price);
  const requestedPage = /^\d+$/.test(search.page || "") ? Number(search.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
  const db = await createClient();
  let productQuery = db.from("products")
    .select("id,slug,name,description,images,price,discount_price,in_stock,vendor_id,category_id,created_at,catalog_scope,global_eta_days_min,global_eta_days_max,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)", { count: "exact" })
    .eq("catalog_scope", "global")
    .eq("is_available", true)
    .eq("in_stock", true)
    .eq("category_id", category.id);
  if (query) productQuery = productQuery.or(`name->>ar.ilike.%${query}%,name->>en.ilike.%${query}%,description->>ar.ilike.%${query}%,description->>en.ilike.%${query}%`);
  if (minimumPrice !== null) productQuery = productQuery.gte("price", minimumPrice);
  if (maximumPrice !== null) productQuery = productQuery.lte("price", maximumPrice);
  const { data, error, count } = await productQuery
    .order(sort === "price" ? "price" : "created_at", { ascending: sort === "price" })
    .order("id", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) console.error("Could not load global store products", { categoryId: category.id, ...getSafeErrorDetails(error) });
  const products = (data ?? []) as unknown as Product[];
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (sort === "price") params.set("sort", sort);
    if (minimumPrice !== null) params.set("min_price", String(minimumPrice));
    if (maximumPrice !== null) params.set("max_price", String(maximumPrice));
    if (nextPage > 1) params.set("page", String(nextPage));
    const searchString = params.toString();
    const path = `/global-store/${encodeURIComponent(category.slug)}`;
    return searchString ? `${path}?${searchString}` : path;
  };
  const description = localized(category.description);
  const storeImage = safeRemoteImage(category.image_url);

  return <main dir="rtl" className="mx-auto max-w-7xl px-4 py-6 sm:py-9 lg:px-8">
    <nav aria-label="مسار التنقل" className="mb-5 text-sm text-[var(--muted)]">
      <Link href="/categories" className="hover:text-[var(--brand-orange)]">التصنيفات</Link>
      <span aria-hidden="true"> / </span>
      <Link href={`/categories/${encodeURIComponent(category.slug)}`} className="hover:text-[var(--brand-orange)]">{localized(category.name)}</Link>
      <span aria-hidden="true"> / </span><span>منتجات عالمية</span>
    </nav>
    <header className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
      {storeImage ? <div className="relative h-40 sm:h-56"><Image src={storeImage} alt="" fill priority sizes="(max-width: 768px) 100vw, 1200px" className="object-cover"/></div> : null}
      <div className="p-5 sm:p-8">
        <p className="text-sm font-bold text-[#749a37]">متجر عالمي · {localized(category.name)}</p>
        <h1 className="mt-1 text-2xl font-black sm:text-3xl">منتجات عالمية</h1>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-[var(--muted)]">{description || `تصفح المنتجات العالمية المنشورة والمتاحة في تصنيف ${localized(category.name)}.`}</p>
      </div>
    </header>
    <form method="get" className="mt-5 grid gap-2 rounded-2xl border border-[var(--line)] p-3 sm:grid-cols-[minmax(12rem,1fr)_12rem_10rem_10rem_auto]">
      <label className="sr-only" htmlFor="global-store-q">ابحث في منتجات هذا المتجر</label>
      <input id="global-store-q" name="q" defaultValue={query} placeholder="ابحث في منتجات هذا التصنيف" className="min-h-11 min-w-0 rounded-xl border border-[var(--line)] px-3"/>
      <label className="sr-only" htmlFor="global-store-sort">ترتيب المنتجات</label>
      <select id="global-store-sort" name="sort" defaultValue={sort} className="min-h-11 rounded-xl border border-[var(--line)] px-3">
        <option value="newest">الأحدث</option>
        <option value="price">السعر: الأقل أولاً</option>
      </select>
      <label className="sr-only" htmlFor="global-store-min">السعر من</label>
      <input id="global-store-min" name="min_price" type="number" min="0" step="0.01" defaultValue={minimumPrice ?? ""} placeholder="السعر من" className="min-h-11 min-w-0 rounded-xl border border-[var(--line)] px-3"/>
      <label className="sr-only" htmlFor="global-store-max">السعر إلى</label>
      <input id="global-store-max" name="max_price" type="number" min="0" step="0.01" defaultValue={maximumPrice ?? ""} placeholder="السعر إلى" className="min-h-11 min-w-0 rounded-xl border border-[var(--line)] px-3"/>
      <button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-5 font-bold text-white">تطبيق</button>
    </form>
    {error ? <p role="alert" className="mt-5 rounded-2xl bg-orange-50 p-5 text-sm text-orange-900">تعذر تحميل المنتجات العالمية لهذا التصنيف الآن.</p>
      : products.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div>
        : <section className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-10 text-center"><p className="font-bold">لا توجد منتجات عالمية متاحة مطابقة لهذه الفلاتر.</p><Link href={`/categories/${encodeURIComponent(category.slug)}`} className="mt-3 inline-block text-sm font-bold text-[var(--brand-orange)]">العودة إلى التصنيف</Link></section>}
    {!error && totalPages > 1 ? <nav aria-label="صفحات المتجر العالمي" className="mt-8 flex items-center justify-center gap-4">
      {page > 1 ? <Link rel="prev" href={pageHref(page - 1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">السابق</Link> : <span aria-disabled="true" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold opacity-50">السابق</span>}
      <span className="text-sm text-[var(--muted)]">صفحة {page} من {totalPages}</span>
      {page < totalPages ? <Link rel="next" href={pageHref(page + 1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">التالي</Link> : <span aria-disabled="true" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold opacity-50">التالي</span>}
    </nav> : null}
  </main>;
}

function parsePrice(value: string | undefined) {
  if (!value || !/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
