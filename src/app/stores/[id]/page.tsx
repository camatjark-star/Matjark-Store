import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeRemoteImage } from "@/lib/marketplace";
import { displayText } from "@/lib/localization";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { ProductCard } from "@/components/storefront/product-card";
import type { Product } from "@/lib/marketplace";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";

export const dynamic = "force-dynamic";
const routePattern = /^[a-zA-Z0-9-]{1,100}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type StoreCategory = { id: string; name: unknown };

function localizedStoreValue(value: unknown) {
  if (typeof value === "string") return displayText(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return displayText(String(record.ar || record.en || ""));
  }
  return "";
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!routePattern.test(id)) return { title: "المتجر" };
  const db = await createClient();
  const query = db.from("vendors").select("business_name,description,logo_url")
    .eq("status", PUBLISHED_VENDOR_STATUS);
  const { data, error } = await (uuidPattern.test(id) ? query.eq("id", id) : query.eq("slug", id)).maybeSingle();
  if (error) throw error;
  const title = localizedStoreValue(data?.business_name) || "المتجر";
  const description = localizedStoreValue(data?.description) || `تسوق منتجات ${title} عبر متجرك.`;
  return {
    title,
    description,
    alternates: { canonical: `/stores/${encodeURIComponent(id)}` },
    openGraph: { type: "website", title, description, images: data?.logo_url ? [data.logo_url] : undefined },
  };
}

export default async function StorePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const [{ id }, paramsValue] = await Promise.all([params, searchParams]);
  const q = (paramsValue.q ?? "").trim().replace(/[%,()]/g, " ").slice(0, 80);
  const requestedCategoryId = (paramsValue.category ?? "").trim();
  const db = await createClient();
  if (!routePattern.test(id)) notFound();

  const storeQuery = db.from("vendors")
    .select("id,slug,business_name,store_address,phone,email,logo_url,banner_url,description,is_open,specialization,category:categories!vendors_category_id_fkey(name)")
    .eq("status", PUBLISHED_VENDOR_STATUS);
  const { data: store, error: storeError } = await (uuidPattern.test(id) ? storeQuery.eq("id", id) : storeQuery.eq("slug", id)).maybeSingle();
  if (storeError) throw storeError;
  if (!store) notFound();

  const categoriesRequest = db.from("vendor_product_categories")
    .select("id,name").eq("vendor_id", store.id).eq("is_active", true).order("sort_order").order("created_at");
  let productQuery = db.from("products").select(PRODUCT_CARD_SELECT)
    .eq("vendor_id", store.id).eq("is_available", true).order("created_at", { ascending: false }).limit(100);
  if (q) productQuery = productQuery.ilike("name->>ar", `%${q}%`);

  let categoriesError;
  let categories: StoreCategory[];
  let selectedCategory: StoreCategory | undefined;
  let result;
  if (requestedCategoryId) {
    const categoryResult = await categoriesRequest;
    categoriesError = categoryResult.error;
    categories = (categoryResult.data ?? []) as StoreCategory[];
    selectedCategory = categories.find((category) => category.id === requestedCategoryId);
    result = selectedCategory
      ? await productQuery.eq("vendor_product_category_id", selectedCategory.id)
      : { data: [], error: null };
  } else {
    const [categoryResult, productResult] = await Promise.all([categoriesRequest, productQuery]);
    categoriesError = categoryResult.error;
    categories = (categoryResult.data ?? []) as StoreCategory[];
    result = productResult;
  }
  const products = (result.data ?? []) as unknown as Product[];
  const category = Array.isArray(store.category) ? store.category[0] : store.category;
  const storeDescription = localizedStoreValue(store.description);
  const banner = safeRemoteImage(store.banner_url);
  const logo = safeRemoteImage(store.logo_url);
  const basePath = `/stores/${store.slug || store.id}`;

  return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
    <header className="relative overflow-hidden rounded-3xl border border-[var(--line)] bg-[#eef5df] p-5 sm:p-8">
      {banner ? <Image src={banner} alt="" fill sizes="(max-width: 768px) 100vw, 80vw" className="object-cover"/> : null}
      <div className="relative flex flex-wrap items-center gap-4">
        {logo ? <Image src={logo} alt="" width={88} height={88} className="h-20 w-20 rounded-2xl border-2 border-white object-cover shadow"/> : <div className="grid h-20 w-20 place-items-center rounded-2xl bg-white text-3xl font-black text-[#688d2e]">{displayText(store.business_name).slice(0, 1)}</div>}
        <div className={banner ? "rounded-xl bg-white/90 p-3" : ""}>
          <h1 className="text-2xl font-black">{displayText(store.business_name)}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{displayText(store.specialization) || displayText(category?.name)}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">{displayText(store.store_address)}</p>
          {storeDescription ? <p className="mt-2 max-w-2xl text-sm leading-6">{storeDescription}</p> : null}
        </div>
      </div>
    </header>

    <h2 className="mt-8 text-xl font-black">أقسام منتجات المتجر</h2>
    {categoriesError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">تعذر تحميل أقسام المتجر.</p> : categories.length ? <nav aria-label="أقسام منتجات المتجر" className="mt-3 flex flex-wrap gap-2">
      <Link href={basePath} aria-current={!requestedCategoryId ? "page" : undefined} className={`rounded-full border px-4 py-2 text-sm font-bold ${!requestedCategoryId ? "border-[var(--brand-green)] bg-[#eef5df]" : "border-[var(--line)]"}`}>كل المنتجات</Link>
      {categories.map((item) => {
        const label = displayText(typeof item.name === "string" ? item.name : item.name && typeof item.name === "object" ? String((item.name as Record<string, unknown>).ar || (item.name as Record<string, unknown>).en || "") : "");
        const active = selectedCategory?.id === item.id;
        return <Link key={item.id} href={`${basePath}?category=${encodeURIComponent(item.id)}`} aria-current={active ? "page" : undefined} className={`rounded-full border px-4 py-2 text-sm font-bold ${active ? "border-[var(--brand-green)] bg-[#eef5df]" : "border-[var(--line)]"}`}>{label}</Link>;
      })}
    </nav> : <p className="mt-2 text-sm text-[var(--muted)]">لا توجد أقسام داخلية لهذا المتجر.</p>}

    <h2 className="mt-8 text-xl font-black">{selectedCategory ? `منتجات ${displayText(typeof selectedCategory.name === "string" ? selectedCategory.name : String((selectedCategory.name as Record<string, unknown>).ar || (selectedCategory.name as Record<string, unknown>).en || ""))}` : "منتجات المتجر"}</h2>
    <form action={basePath} className="mt-3 flex gap-2">
      {selectedCategory ? <input type="hidden" name="category" value={selectedCategory.id}/> : null}
      <input name="q" defaultValue={q} placeholder="ابحث في منتجات المتجر" className="min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3 py-3 text-sm"/>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white">بحث</button>
    </form>
    {result.error ? <p role="alert" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل المنتجات.</p> : products.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <p className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">{selectedCategory ? "لا توجد منتجات في هذا القسم حالياً." : "لا توجد منتجات في هذا المتجر حالياً."}</p>}
  </section>;
}
