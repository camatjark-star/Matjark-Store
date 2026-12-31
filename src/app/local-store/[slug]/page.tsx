import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/storefront/product-card";
import { createClient } from "@/lib/supabase/server";
import { localized, safeRemoteImage, type Localized, type Product } from "@/lib/marketplace";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 24;
type LocalStoreCategory = { id: string; slug: string; name: Localized; description: Localized; image_url: string | null };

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
  const categoryResult = await loadCategory(decodeRouteSlug(routeSlug));
  if (!categoryResult.data) return { title: "متجر المنتجات المحلية" };
  const category = categoryResult.data as unknown as LocalStoreCategory;
  const title = `منتجات محلية - ${localized(category.name)}`;
  return {
    title,
    description: localized(category.description) || `منتجات محلية متاحة في قسم ${localized(category.name)}.`,
    alternates: { canonical: `/local-store/${encodeURIComponent(category.slug)}` },
    openGraph: {
      type: "website",
      title,
      description: localized(category.description) || `منتجات محلية في قسم ${localized(category.name)}.`,
      images: category.image_url ? [category.image_url] : undefined,
    },
  };
}

export default async function LocalCategoryStorePage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ slug: routeSlug }, search] = await Promise.all([params, searchParams]);
  const requestedPage = /^\d+$/.test(search.page || "") ? Number(search.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
  const categoryResult = await loadCategory(decodeRouteSlug(routeSlug));
  if (categoryResult.error) {
    console.error("Could not load local storefront category", getSafeErrorDetails(categoryResult.error));
    return <main dir="rtl" className="mx-auto max-w-7xl px-4 py-8"><p role="alert" className="rounded-2xl bg-orange-50 p-5 text-sm text-orange-900">تعذر تحميل متجر المنتجات المحلية الآن.</p></main>;
  }
  if (!categoryResult.data) notFound();
  const category = categoryResult.data as unknown as LocalStoreCategory;
  const db = await createClient();
  const { data, error, count } = await db.from("products")
    .select("id,slug,name,description,images,price,discount_price,in_stock,vendor_id,local_store_id,category_id,created_at,catalog_scope,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order),local_store:local_category_stores!products_local_store_fk(name,status)", { count: "exact" })
    .eq("catalog_scope", "local")
    .is("vendor_id", null)
    .is("admin_deleted_at", null)
    .eq("is_available", true)
    .eq("category_id", category.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) console.error("Could not load local category store products", { categoryId: category.id, ...getSafeErrorDetails(error) });
  const products = (data ?? []) as unknown as Product[];
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);
  const pageHref = (nextPage: number) => {
    const path = `/local-store/${encodeURIComponent(category.slug)}`;
    return nextPage > 1 ? `${path}?page=${nextPage}` : path;
  };
  const cover = safeRemoteImage(category.image_url);

  return <main dir="rtl" className="mx-auto max-w-7xl px-4 py-7 sm:py-9 lg:px-8">
    <nav aria-label="مسار التنقل" className="mb-5 text-sm text-[var(--muted)]">
      <Link href="/categories" className="hover:text-[var(--brand-orange)]">الأقسام</Link>
      <span aria-hidden="true"> / </span>
      <Link href={`/categories/${encodeURIComponent(category.slug)}`} className="hover:text-[var(--brand-orange)]">{localized(category.name)}</Link>
      <span aria-hidden="true"> / </span>
      <span>منتجات محلية</span>
    </nav>
    <header className="relative overflow-hidden rounded-3xl bg-[#eef5df] p-5 sm:p-8">
      {cover ? <Image src={cover} alt="" fill priority sizes="100vw" className="object-cover opacity-15"/> : null}
      <div className="relative">
        <p className="text-sm font-bold text-[#526f25]">متجر القسم</p>
        <h1 className="mt-1 text-2xl font-black sm:text-3xl">منتجات محلية · {localized(category.name)}</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">منتجات الموردين المحليين المعتمدة والمتاحة في هذا القسم.</p>
        <p className="mt-3 text-xs font-bold text-[#526f25]">{count ?? products.length} منتج</p>
      </div>
    </header>
    {error ? <p role="alert" className="mt-5 rounded-2xl bg-orange-50 p-5 text-sm text-orange-900">تعذر تحميل المنتجات المحلية لهذا القسم الآن.</p>
      : products.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div>
        : <section className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-10 text-center"><p className="font-bold">لا توجد منتجات محلية متاحة في هذا القسم حاليًا.</p><Link href={`/categories/${encodeURIComponent(category.slug)}`} className="mt-3 inline-block text-sm font-bold text-[var(--brand-orange)]">العودة إلى القسم</Link></section>}
    {!error && totalPages > 1 ? <nav aria-label="صفحات متجر المنتجات المحلية" className="mt-8 flex items-center justify-center gap-4">
      {page > 1 ? <Link rel="prev" href={pageHref(page - 1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">السابق</Link> : <span aria-disabled="true" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold opacity-50">السابق</span>}
      <span className="text-sm text-[var(--muted)]">صفحة {page} من {totalPages}</span>
      {page < totalPages ? <Link rel="next" href={pageHref(page + 1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">التالي</Link> : <span aria-disabled="true" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold opacity-50">التالي</span>}
    </nav> : null}
  </main>;
}
