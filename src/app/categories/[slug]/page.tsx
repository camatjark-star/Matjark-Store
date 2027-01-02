import type { Metadata } from "next";
import { cache } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCachedStorefrontCategories } from "@/lib/storefront-cache";
import { localized, safeRemoteImage } from "@/lib/marketplace";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { displayText } from "@/lib/localization";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
export const dynamic = "force-dynamic";
type CategoryStore = { id: string; slug: string | null; business_name: string; phone: string | null; logo_url: string | null; banner_url: string | null; specialization: string | null; city: string | null; region: string | null; store_address: string | null; is_open: boolean };
function decodeRouteSlug(slug: string) {
 try { return decodeURIComponent(slug); } catch { return slug; }
}
const loadActiveCategory = cache(async (slug: string) => {
 const db = await createClient();
 return db.from("categories").select("id,name,description,image_url,slug").eq("slug", slug).eq("is_active", true).maybeSingle();
});
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const { slug: routeSlug } = await params; const slug = decodeRouteSlug(routeSlug); const { data } = await loadActiveCategory(slug); const description = data?.description && typeof data.description === "object" ? localized(data.description) : "تسوق المنتجات من متاجر متجرك في هذا القسم."; return { title: data ? localized(data.name) : "الأقسام", description, alternates: { canonical: `/categories/${encodeURIComponent(slug)}` }, openGraph: { type: "website", title: data ? localized(data.name) : "الأقسام", description, images: data?.image_url ? [data.image_url] : undefined } }; }
export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
 const { slug: routeSlug } = await params; const slug = decodeRouteSlug(routeSlug); const db = await createClient();
 const [{ data: categoryFromQuery }, { categories: cachedCategories }] = await Promise.all([
  loadActiveCategory(slug),
  getCachedStorefrontCategories(),
 ]);
 const category = categoryFromQuery ?? cachedCategories.find((item) => item.slug === slug);
 if (!category) notFound();
 const [{ data: linkedStores, error: linksError }, { data: primaryStores, error: primaryStoresError }, { data: globalProducts, error: globalProductsError }, { data: localProducts, error: localProductsError, count: localProductCount }] = await Promise.all([
  db.from("vendor_categories").select("vendor:vendors!inner(id,slug,business_name,phone,logo_url,banner_url,specialization,city,region,store_address,is_open)").eq("category_id", category.id).eq("vendor.status", PUBLISHED_VENDOR_STATUS).limit(500),
  db.from("vendors").select("id,slug,business_name,phone,logo_url,banner_url,specialization,city,region,store_address,is_open,status").eq("category_id", category.id).eq("status", PUBLISHED_VENDOR_STATUS).order("business_name").limit(500),
  db.from("products").select("id,images,stock_quantity,variants:product_variants_public(id,is_available,stock_quantity)", { count: "exact" }).eq("catalog_scope", "global").eq("is_available", true).eq("category_id", category.id).order("created_at", { ascending: false }).limit(500),
  db.from("products").select("id,images", { count: "exact" }).eq("catalog_scope", "local").is("vendor_id", null).is("admin_deleted_at", null).eq("is_available", true).eq("category_id", category.id).order("created_at", { ascending: false }).limit(1),
 ]);
 if (globalProductsError) console.error("Could not load global products for category", { categoryId: category.id, ...getSafeErrorDetails(globalProductsError) });
 if (localProductsError) console.error("Could not load local products for category", { categoryId: category.id, ...getSafeErrorDetails(localProductsError) });
 const storeMap = new Map<string, CategoryStore>();
 for (const store of primaryStores ?? []) {
  storeMap.set(store.id, store as unknown as CategoryStore);
 }
 for (const link of linkedStores ?? []) {
  const store = Array.isArray(link.vendor) ? link.vendor[0] : link.vendor;
  if (store) storeMap.set(store.id, store as unknown as CategoryStore);
 }
 const stores = [...storeMap.values()].sort((a, b) => displayText(a.business_name).localeCompare(displayText(b.business_name), "ar"));
 const storesError = Boolean((primaryStoresError || linksError) && !stores.length);
 const availableGlobalProducts = (globalProducts ?? []).filter((product) => {
  const variants = (product as unknown as { variants?: Array<{ is_available?: boolean }> }).variants ?? [];
  const stockQuantity = Number((product as unknown as { stock_quantity?: number }).stock_quantity ?? 0);
  return variants.length ? variants.some((variant) => variant.is_available !== false) : stockQuantity > 0;
 });
 const availableGlobalProductCount = availableGlobalProducts.length;
 const globalStoreImage = availableGlobalProducts[0]?.images;
 const globalStoreCover = Array.isArray(globalStoreImage) ? globalStoreImage.find((value): value is string => typeof value === "string" && Boolean(safeRemoteImage(value))) : undefined;
 const globalStoreImageUrl = globalStoreCover ? safeRemoteImage(globalStoreCover) : null;
 const localStoreImage = localProducts?.[0]?.images;
 const localStoreCover = Array.isArray(localStoreImage) ? localStoreImage.find((value): value is string => typeof value === "string" && Boolean(safeRemoteImage(value))) : undefined;
 const localStoreImageUrl = localStoreCover ? safeRemoteImage(localStoreCover) : null;
 const desc = categoryFromQuery?.description && typeof categoryFromQuery.description === "object" ? (categoryFromQuery.description as Record<string, unknown>).ar || (categoryFromQuery.description as Record<string, unknown>).en : categoryFromQuery?.description;
 return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
  <div className="flex items-center gap-4">{safeRemoteImage(category.image_url) ? <Image src={safeRemoteImage(category.image_url)!} alt="" width={72} height={72} className="h-16 w-16 rounded-2xl object-cover"/> : null}<div><h1 className="text-2xl font-black">{localized(category.name)}</h1>{typeof desc === "string" && desc ? <p className="mt-1 text-sm text-[var(--muted)]">{desc}</p> : null}</div></div>
  <h2 className="mt-7 text-lg font-black">المتاجر والكتالوجات في هذا القسم</h2>
  {globalProductsError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">تعذر التحقق من المنتجات العالمية لهذا القسم حالياً.</p> : null}
  {localProductsError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">تعذر تحميل متجر المنتجات المحلية لهذا القسم حاليًا.</p> : null}
  {stores.length || availableGlobalProductCount || localProductCount ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
   {localProductCount ? <Link href={`/local-store/${encodeURIComponent(category.slug)}`} className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] transition hover:border-[var(--brand-green)] hover:shadow-md">
    <div className="relative h-24 bg-[#eef5df]">{localStoreImageUrl ? <Image src={localStoreImageUrl} alt="" fill sizes="(max-width: 640px) 50vw, 260px" className="object-cover"/> : null}<span className="absolute bottom-2 right-3 rounded-full bg-[#eef5df] px-2.5 py-1 text-[10px] font-bold text-[#526f25]">محلي</span></div>
    <div className="p-3"><strong className="line-clamp-1 text-sm">منتجات محلية</strong><p className="mt-1 line-clamp-1 text-xs text-[var(--muted)]">{localized(category.name)}</p><p className="mt-2 text-xs font-bold text-[var(--brand-orange)]">{localProductCount} منتج متاح</p></div>
   </Link> : null}
   {availableGlobalProductCount ? <Link href={`/global-store/${encodeURIComponent(category.slug)}`} className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] transition hover:border-[var(--brand-green)] hover:shadow-md">
    <div className="relative h-24 bg-[#eef5df]">{globalStoreImageUrl ? <Image src={globalStoreImageUrl} alt="" fill sizes="(max-width: 640px) 50vw, 260px" className="object-cover"/> : null}<span className="absolute bottom-2 right-3 rounded-full bg-[#eef5df] px-2.5 py-1 text-[10px] font-bold text-[#526f25]">عالمي</span></div>
    <div className="p-3"><strong className="line-clamp-1 text-sm">منتجات عالمية</strong><p className="mt-1 line-clamp-1 text-xs text-[var(--muted)]">{localized(category.name)}</p><p className="mt-2 text-xs font-bold text-[var(--brand-orange)]">{availableGlobalProductCount} منتج متاح</p></div>
   </Link> : null}
   {stores.map((store) => {
   const banner = safeRemoteImage(store.banner_url);
   const logo = safeRemoteImage(store.logo_url);
   return <Link key={store.id} href={`/stores/${store.slug || store.id}`} className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] transition hover:border-[var(--brand-green)] hover:shadow-md">
    <div className="relative h-24 bg-[#eef5df]">{banner ? <Image src={banner} alt="" fill sizes="(max-width: 640px) 50vw, 260px" className="object-cover"/> : null}<div className="absolute bottom-2 right-3 grid h-14 w-14 place-items-center overflow-hidden rounded-xl border-2 border-white bg-white text-xl font-black text-[#688d2e] shadow">{logo ? <Image src={logo} alt="" width={56} height={56} className="h-full w-full object-cover"/> : displayText(store.business_name).slice(0,1)}</div><span className="absolute left-2 top-2 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-[var(--muted)]">محلي</span></div>
    <div className="p-3"><span className="flex items-start justify-between gap-2"><strong className="line-clamp-1 text-sm">{displayText(store.business_name)}</strong><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${store.is_open ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "bg-[var(--surface)] text-[var(--muted)]"}`}>{store.is_open ? "مفتوح" : "مغلق"}</span></span><p className="mt-1 line-clamp-1 text-xs text-[var(--muted)]">{displayText(store.specialization || localized(category.name))}</p><p className="mt-1 line-clamp-1 text-xs text-[var(--muted)]">{[store.city, store.region, store.store_address].filter(Boolean).map(displayText).join("، ")}</p></div>
    <div className="px-3 pb-3">{store.phone ? <p dir="ltr" className="text-xs font-bold text-[var(--brand-orange)]">{displayText(store.phone)}</p> : null}</div>
   </Link>;
  })}</div> : storesError || linksError || globalProductsError || localProductsError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">تعذر تحميل المتاجر حالياً.</p> : <p className="mt-3 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد متاجر أو منتجات عالمية في هذا القسم حالياً.</p>}
 </section>;
}
