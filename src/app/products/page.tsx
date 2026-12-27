import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import type { Product, Localized } from "@/lib/marketplace";
import { localized } from "@/lib/marketplace";
import { ProductCard } from "@/components/storefront/product-card";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export const metadata: Metadata = { title: "المنتجات", description: "تصفح المنتجات المحلية والعالمية المتاحة في متجرك.", alternates: { canonical: "/products" } };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;
const NO_CATEGORY_ID = "00000000-0000-0000-0000-000000000000";
const GLOBAL_PRODUCT_LIST_SELECT = "id,slug,name,description,images,price,discount_price,in_stock,vendor_id,category_id,created_at,catalog_scope,global_eta_days_min,global_eta_days_max,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)";
type Category = { id: string; slug: string; name: Localized };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; discount?: string; category?: string; page?: string }> }) {
  const params = await searchParams;
  const requestedPage = /^\d+$/.test(params.page || "") ? Number(params.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
  const from = (page - 1) * PAGE_SIZE;
  const term = params.q?.trim().replace(/[%_,()[\]."'\\*]/g, " ").slice(0, 80) ?? "";
  const categorySlug = (params.category || "").trim().slice(0, 100);
  const sortByPrice = params.sort === "price";
  const onlyDiscounted = params.discount === "true";
  const db = await createClient();
  const { data: categoryRows, error: categoriesError } = await db.from("categories")
    .select("id,slug,name").eq("is_active", true).order("sort_order").limit(100);
  const categories = (categoryRows ?? []) as unknown as Category[];
  const selectedCategory = categories.find((category) => category.slug === categorySlug);

  const prefixSize = from + PAGE_SIZE + 1;
  const searchFilter = `name->>ar.ilike.%${term}%,name->>en.ilike.%${term}%,description->>ar.ilike.%${term}%`;
  let localQuery = db.from("products").select(PRODUCT_CARD_SELECT)
    .eq("catalog_scope", "local").eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS);
  let globalQuery = db.from("products").select(GLOBAL_PRODUCT_LIST_SELECT)
    .eq("catalog_scope", "global").eq("is_available", true);
  if (term) {
    localQuery = localQuery.or(searchFilter);
    globalQuery = globalQuery.or(searchFilter);
  }
  if (onlyDiscounted) {
    localQuery = localQuery.not("discount_price", "is", null);
    globalQuery = globalQuery.not("discount_price", "is", null);
  }
  if (categorySlug) {
    const categoryId = selectedCategory?.id ?? NO_CATEGORY_ID;
    localQuery = localQuery.eq("category_id", categoryId);
    globalQuery = globalQuery.eq("category_id", categoryId);
  }
  localQuery = localQuery.order(sortByPrice ? "price" : "created_at", { ascending: sortByPrice })
    .order("id", { ascending: true }).range(0, prefixSize - 1);
  globalQuery = globalQuery.order(sortByPrice ? "price" : "created_at", { ascending: sortByPrice })
    .order("id", { ascending: true }).range(0, prefixSize - 1);
  const [localResult, globalResult] = await Promise.all([localQuery, globalQuery]);
  const error = localResult.error || globalResult.error;
  if (localResult.error) console.error("Could not load local products", getSafeErrorDetails(localResult.error));
  if (globalResult.error) console.error("Could not load global products", getSafeErrorDetails(globalResult.error));
  if (categoriesError) console.error("Could not load product categories", getSafeErrorDetails(categoriesError));
  const products = [...(localResult.data ?? []), ...(globalResult.data ?? [])] as unknown as Product[];
  products.sort((left, right) => {
    const comparison = sortByPrice
      ? Number(left.price) - Number(right.price)
      : Date.parse(right.created_at) - Date.parse(left.created_at);
    return comparison || left.id.localeCompare(right.id);
  });
  const pageCandidates = products.slice(from, from + PAGE_SIZE);
  const pageProducts = onlyDiscounted
    ? pageCandidates.filter(product => Number(product.discount_price) > 0 && Number(product.discount_price) < Number(product.price))
    : pageCandidates;
  const hasMore = products.length > from + PAGE_SIZE;

  const pageHref = (nextPage: number) => {
    const search = new URLSearchParams();
    if (term) search.set("q", term);
    if (categorySlug) search.set("category", categorySlug);
    if (sortByPrice) search.set("sort", "price");
    if (onlyDiscounted) search.set("discount", "true");
    if (nextPage > 1) search.set("page", String(nextPage));
    const queryString = search.toString();
    return queryString ? `/products?${queryString}` : "/products";
  };
  const heading = term ? `نتائج البحث عن «${term}»` : onlyDiscounted ? "العروض والخصومات" : "جميع المنتجات";

  return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
    <p className="text-xs font-bold text-[#749a37]">منتجات محلية وعالمية منشورة</p>
    <h1 className="mt-1 text-2xl font-black">{heading}</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">تظهر المنتجات المتاحة فقط، وتُعرض المنتجات العالمية وفق بيانات العرض العامة.</p>
    <form method="get" className="mt-5 grid gap-2 rounded-2xl border border-[var(--line)] p-3 sm:grid-cols-[1fr_14rem_12rem_12rem_auto]">
      <label className="sr-only" htmlFor="products-q">ابحث عن منتج</label>
      <input id="products-q" name="q" defaultValue={term} placeholder="ابحث باسم المنتج أو وصفه" className="min-h-11 min-w-0 rounded-xl border border-[var(--line)] px-3"/>
      <label className="sr-only" htmlFor="products-category">التصنيف</label>
      <select id="products-category" name="category" defaultValue={categorySlug} className="min-h-11 rounded-xl border border-[var(--line)] px-3">
        <option value="">كل التصنيفات</option>
        {categories.map((category) => <option key={category.id} value={category.slug}>{localized(category.name)}</option>)}
      </select>
      <label className="sr-only" htmlFor="products-sort">ترتيب المنتجات</label>
      <select id="products-sort" name="sort" defaultValue={sortByPrice ? "price" : "newest"} className="min-h-11 rounded-xl border border-[var(--line)] px-3">
        <option value="newest">الأحدث</option>
        <option value="price">السعر: الأقل أولاً</option>
      </select>
      <label className="sr-only" htmlFor="products-discount">فلتر العروض</label>
      <select id="products-discount" name="discount" defaultValue={onlyDiscounted ? "true" : "false"} className="min-h-11 rounded-xl border border-[var(--line)] px-3">
        <option value="false">كل الأسعار</option>
        <option value="true">العروض والخصومات</option>
      </select>
      <button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-5 font-bold text-white">بحث</button>
    </form>
    {categoriesError ? <p role="status" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل التصنيفات؛ ما زال بالإمكان البحث في المنتجات.</p> : null}
    {error ? <Status role="alert">تعذر تحميل المنتجات. حاول تحديث الصفحة.</Status> : pageProducts.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{pageProducts.map(product => <ProductCard key={product.id} product={product} />)}</div> : <Status>لا توجد منتجات متاحة وفق هذا الاختيار حالياً.</Status>}
    {!error && hasMore ? <Link className="mx-auto mt-8 block w-fit rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold" href={pageHref(page + 1)}>عرض المزيد</Link> : null}
  </section>;
}

function Status({ children, role = "status" }: { children: React.ReactNode; role?: "status" | "alert" }) {
  return <p role={role} className="mt-6 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-5 py-10 text-center text-sm text-[var(--muted)]">{children}</p>;
}
