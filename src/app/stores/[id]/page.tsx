import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { safeRemoteImage } from "@/lib/marketplace";
import { displayText } from "@/lib/localization";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { StoreProductFilter } from "@/components/storefront/store-product-filter";
import type { Product } from "@/lib/marketplace";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { SITE_ORIGIN } from "@/lib/site";

export const dynamic = "force-dynamic";
const routePattern = /^[a-zA-Z0-9-]{1,100}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type StoreCategory = { id: string; name: unknown };
function publicStoreRouteId(store: { id: string; slug: string | null }) {
  return store.slug && routePattern.test(store.slug) ? store.slug : store.id;
}
const loadStore = cache(async (id: string) => {
  const db = await createClient();
  const query = db.from("vendors")
    .select("id,slug,business_name,store_address,phone,email,logo_url,banner_url,description,is_open,specialization,settings,category:categories!vendors_category_id_fkey(name)")
    .eq("status", PUBLISHED_VENDOR_STATUS);
  return (uuidPattern.test(id) ? query.eq("id", id) : query.eq("slug", id)).maybeSingle();
});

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
  const { data, error } = await loadStore(id);
  if (error) throw error;
  const title = localizedStoreValue(data?.business_name) || "المتجر";
  const description = localizedStoreValue(data?.description) || `تسوق منتجات ${title} عبر متجرك.`;
  return {
    title,
    description,
    alternates: { canonical: `/stores/${encodeURIComponent(data ? publicStoreRouteId(data) : id)}` },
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
  if (!routePattern.test(id)) notFound();

  const { data: store, error: storeError } = await loadStore(id);
  if (storeError) throw storeError;
  if (!store) notFound();

  const db = await createClient();
  const unifiedLocalCatalog = Boolean(
    store.settings
    && typeof store.settings === "object"
    && !Array.isArray(store.settings)
    && (store.settings as Record<string, unknown>).platform_unified_store === true,
  );
  const categoriesRequest = db.from("vendor_product_categories")
    .select("id,name").eq("vendor_id", store.id).eq("is_active", true).order("sort_order").order("created_at");
  let productQuery = db.from("products").select(PRODUCT_CARD_SELECT)
    .eq("vendor_id", store.id).eq("is_available", true).order("created_at", { ascending: false }).range(0, 23);
  if (q) productQuery = productQuery.or(`name->>ar.ilike.%${q}%,name->>en.ilike.%${q}%`);
  const shouldLoadInitialProducts = !unifiedLocalCatalog || Boolean(requestedCategoryId || q);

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
  } else if (shouldLoadInitialProducts) {
    const [categoryResult, productResult] = await Promise.all([categoriesRequest, productQuery]);
    categoriesError = categoryResult.error;
    categories = (categoryResult.data ?? []) as StoreCategory[];
    result = productResult;
  } else {
    const categoryResult = await categoriesRequest;
    categoriesError = categoryResult.error;
    categories = (categoryResult.data ?? []) as StoreCategory[];
    result = { data: [], error: null };
  }
  const products = (result.data ?? []) as unknown as Product[];
  const category = Array.isArray(store.category) ? store.category[0] : store.category;
  const storeDescription = localizedStoreValue(store.description);
  const banner = safeRemoteImage(store.banner_url);
  const logo = safeRemoteImage(store.logo_url);
  const publicStoreUrl = `${SITE_ORIGIN}/stores/${encodeURIComponent(publicStoreRouteId(store))}`;
  const structuredStore = {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${publicStoreUrl}#store`,
    name: localizedStoreValue(store.business_name),
    description: storeDescription || undefined,
    url: publicStoreUrl,
    image: logo || undefined,
    telephone: store.phone || undefined,
    address: store.store_address ? { "@type": "PostalAddress", streetAddress: store.store_address, addressCountry: "EG" } : undefined,
  };

  return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredStore).replace(/</g, "\\u003c") }} />
    <header className="relative overflow-hidden rounded-3xl border border-[var(--line)] bg-[#eef5df] p-5 sm:p-8">
      {banner ? (
        <div className="relative -mx-5 -mt-5 mb-4 h-40 overflow-hidden sm:-mx-8 sm:-mt-8 sm:mb-6 sm:h-52 lg:h-60">
          <Image src={banner} alt="" fill sizes="(max-width: 768px) 100vw, 80vw" className="object-cover" loading="eager"/>
        </div>
      ) : null}
      <div className="relative flex flex-wrap items-center gap-4">
        {logo ? <Image src={logo} alt="" width={88} height={88} className="h-20 w-20 rounded-2xl border-2 border-white object-cover shadow"/> : <div className="grid h-20 w-20 place-items-center rounded-2xl bg-white text-3xl font-black text-[#688d2e]">{displayText(store.business_name).slice(0, 1)}</div>}
        <div className={`min-w-0 flex-1 ${banner ? "rounded-xl bg-white/90 p-3" : ""}`}>
          <h1 className="text-2xl font-black">{displayText(store.business_name)}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{displayText(store.specialization) || displayText(category?.name)}</p>
          {store.store_address ? <p className="mt-1 text-xs text-[var(--muted)]">{displayText(store.store_address)}</p> : null}
          {store.phone ? <p className="mt-1 text-sm"><span className="font-bold text-[var(--muted)]">رقم التواصل: </span><a dir="ltr" href={`tel:${displayText(store.phone).replace(/\s+/g,"")}`} className="inline-block font-bold text-[var(--brand-orange)]">{displayText(store.phone)}</a></p> : null}
          {storeDescription ? <p className="mt-2 max-w-2xl text-sm leading-6">{storeDescription}</p> : null}
        </div>
      </div>
    </header>

    <StoreProductFilter
      storeId={store.id}
      unifiedLocalCatalog={unifiedLocalCatalog}
      categories={categories.map((item) => ({ id: item.id, label: localizedStoreValue(item.name) }))}
      categoriesError={Boolean(categoriesError)}
      initialCategoryId={requestedCategoryId}
      initialQuery={q}
      initialProducts={products}
      initialProductsError={Boolean(result.error)}
    />
  </section>;
}
