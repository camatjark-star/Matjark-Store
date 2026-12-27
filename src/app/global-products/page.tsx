import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ProductCard } from "@/components/storefront/product-card";
import { localized, type Localized, type Product } from "@/lib/marketplace";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export const metadata: Metadata = { title: "منتجات عالمية", description: "تصفح منتجات التوريد الدولي مع الأسعار ومدة الشحن المتوقعة." };
export const dynamic = "force-dynamic";

type Category = { id: string; slug: string; name: Localized; image_url: string | null };
const PAGE_SIZE = 20;

export default async function GlobalProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  const params = await searchParams;
  const q = (params.q || "").trim().replace(/[%_,()[\]."'\\*]/g, " ").slice(0, 80);
  const categorySlug = (params.category || "").trim().slice(0, 100);
  const requestedPage = /^\d+$/.test(params.page || "") ? Number(params.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
  const db = await createClient();
  const [{ data: categories, error: categoriesError }, categoryResult] = await Promise.all([
    db.from("categories").select("id,slug,name,image_url").eq("is_active", true).order("sort_order").limit(100),
    categorySlug ? db.from("categories").select("id").eq("slug", categorySlug).eq("is_active", true).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  let query = db.from("products").select("id,slug,name,description,images,price,discount_price,in_stock,vendor_id,category_id,created_at,catalog_scope,global_eta_days_min,global_eta_days_max,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)", { count: "exact" })
    .eq("catalog_scope", "global").eq("is_available", true).order("created_at", { ascending: false }).order("id", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`name->>ar.ilike.%${q}%,name->>en.ilike.%${q}%`);
  if (categorySlug && categoryResult.data?.id) query = query.eq("category_id", categoryResult.data.id);
  if (categorySlug && !categoryResult.data) query = query.eq("id", "00000000-0000-0000-0000-000000000000");
  const { data, error, count } = await query;
  if (categoriesError) console.error("Could not load global product categories", getSafeErrorDetails(categoriesError));
  if (categoryResult.error) console.error("Could not resolve global product category", getSafeErrorDetails(categoryResult.error));
  if (error) console.error("Could not load global products", getSafeErrorDetails(error));
  const products = (data ?? []) as unknown as Product[];
  const activeCategories = (categories ?? []) as unknown as Category[];
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);
  const pageHref = (nextPage: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (categorySlug) search.set("category", categorySlug);
    if (nextPage > 1) search.set("page", String(nextPage));
    const queryString = search.toString();
    return queryString ? `/global-products?${queryString}` : "/global-products";
  };

  return <main dir="rtl" className="mx-auto max-w-7xl px-4 py-6 sm:py-9 lg:px-8">
    <nav aria-label="مسار التنقل" className="mb-5 text-sm text-[var(--muted)]"><Link href="/store" className="hover:text-[var(--brand-orange)]">المتجر</Link><span aria-hidden="true"> / </span><span>منتجات عالمية</span></nav>
    <header className="rounded-3xl bg-[#eef5df] p-5 sm:p-8"><p className="text-sm font-bold text-[#749a37]">تسوق من موردين دوليين</p><h1 className="mt-1 text-2xl font-black sm:text-3xl">منتجات عالمية</h1><p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--muted)]">السعر المعروض هو سعر البيع للعميل. مدة الشحن الدولية تظهر داخل كل منتج، ولا نعرض بيانات حساب المورد.</p></header>
    <form method="get" className="mt-5 grid gap-2 rounded-2xl border border-[var(--line)] p-3 sm:grid-cols-[1fr_16rem_auto]">
      <label className="sr-only" htmlFor="global-q">ابحث في المنتجات العالمية</label><input id="global-q" name="q" defaultValue={q} placeholder="ابحث عن منتج عالمي" className="min-h-11 min-w-0 rounded-xl border border-[var(--line)] px-3"/>
      <label className="sr-only" htmlFor="global-category">التصنيف</label><select id="global-category" name="category" defaultValue={categorySlug} className="min-h-11 rounded-xl border border-[var(--line)] px-3"><option value="">كل التصنيفات</option>{activeCategories.map(category => <option key={category.id} value={category.slug}>{localized(category.name)}</option>)}</select>
      <button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-5 font-bold text-white">بحث</button>
    </form>
    {categoriesError || categoryResult.error ? <p role="status" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">تعذر تحميل بعض خيارات التصفية.</p> : null}
    {error ? <p role="alert" className="mt-5 rounded-2xl bg-orange-50 p-5 text-sm text-orange-900">تعذر تحميل المنتجات العالمية الآن. أعد المحاولة بعد قليل.</p> : products.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{products.map(product => <ProductCard key={product.id} product={product}/>)}</div> : <section className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-10 text-center"><p className="font-bold">لا توجد منتجات عالمية مطابقة حاليًا.</p><Link href="/global-products" className="mt-3 inline-block text-sm font-bold text-[var(--brand-orange)]">عرض كل المنتجات العالمية</Link></section>}
    {!error && totalPages > 1 ? <nav aria-label="صفحات المنتجات العالمية" className="mt-8 flex items-center justify-center gap-4">
      {page > 1 ? <Link rel="prev" href={pageHref(page - 1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">السابق</Link> : <span aria-disabled="true" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold opacity-50">السابق</span>}
      <span className="text-sm text-[var(--muted)]">صفحة {page} من {totalPages}</span>
      {page < totalPages ? <Link rel="next" href={pageHref(page + 1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">التالي</Link> : <span aria-disabled="true" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold opacity-50">التالي</span>}
    </nav> : null}
  </main>;
}
