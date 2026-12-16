import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { ProductCard } from "@/components/storefront/product-card";
import type { Product } from "@/lib/marketplace";
import { localized, safeRemoteImage } from "@/lib/marketplace";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { displayText } from "@/lib/localization";
export const dynamic = "force-dynamic";
type CategoryStore = { id: string; slug: string | null; business_name: string; logo_url: string | null; is_open: boolean };
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const { slug } = await params; const db = await createClient(); const { data } = await db.from("categories").select("name,description,image_url").eq("slug", slug).eq("is_active", true).maybeSingle(); const description = data?.description && typeof data.description === "object" ? localized(data.description) : "تسوق المنتجات من متاجر متجرك في هذا القسم."; return { title: data ? localized(data.name) : "الأقسام", description, alternates: { canonical: `/categories/${encodeURIComponent(slug)}` }, openGraph: { type: "website", title: data ? localized(data.name) : "الأقسام", description, images: data?.image_url ? [data.image_url] : undefined } }; }
export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
 const { slug } = await params; const db = await createClient(); const { data: category } = await db.from("categories").select("id,name,description,image_url").eq("slug", slug).eq("is_active", true).maybeSingle(); if (!category) notFound();
 const [{ data: links, error: linksError }, { data, error }] = await Promise.all([
  db.from("vendor_categories").select("vendor_id,vendor:vendors!inner(id,slug,business_name,logo_url,is_open,status)").eq("category_id", category.id).eq("vendor.status", PUBLISHED_VENDOR_STATUS).limit(500),
  db.from("products").select(`${PRODUCT_CARD_SELECT},vendor_id`).eq("category_id", category.id).eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).order("created_at", { ascending: false }).limit(100),
 ]);
 const linkedIds = (links ?? []).map((row) => row.vendor_id);
 const productVendorIds = [...new Set((data ?? []).map((row) => (row as unknown as { vendor_id?: string }).vendor_id).filter((id): id is string => Boolean(id)))];
 const vendorIds = [...new Set([...linkedIds, ...productVendorIds])];
 const [{ data: primaryStores }, { data: fallbackStores }] = await Promise.all([
  db.from("vendors").select("id,slug,business_name,logo_url,is_open,status").eq("category_id", category.id).eq("status", PUBLISHED_VENDOR_STATUS).order("business_name").limit(500),
  vendorIds.length
  ? await db.from("vendors").select("id,slug,business_name,logo_url,is_open,status").in("id", vendorIds).eq("status", PUBLISHED_VENDOR_STATUS).order("business_name").limit(500)
   : { data: [] },
 ]);
 const storeMap = new Map<string, CategoryStore>();
 for (const row of links ?? []) {
  const store = Array.isArray(row.vendor) ? row.vendor[0] : row.vendor;
  if (store?.id) storeMap.set(store.id, store as unknown as CategoryStore);
 }
 for (const store of [...(primaryStores ?? []), ...(fallbackStores ?? [])]) {
  storeMap.set(store.id, store as unknown as CategoryStore);
 }
 const stores = [...storeMap.values()].sort((a, b) => displayText(a.business_name).localeCompare(displayText(b.business_name), "ar"));
 const products = (data ?? []) as unknown as Product[]; const desc = category.description && typeof category.description === "object" ? (category.description as Record<string, unknown>).ar || (category.description as Record<string, unknown>).en : category.description;
 return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8"><div className="flex items-center gap-4">{safeRemoteImage(category.image_url) ? <Image src={safeRemoteImage(category.image_url)!} alt="" width={72} height={72} className="h-16 w-16 rounded-2xl object-cover"/> : null}<div><h1 className="text-2xl font-black">{localized(category.name)}</h1>{typeof desc === "string" && desc ? <p className="mt-1 text-sm text-[var(--muted)]">{desc}</p> : null}</div></div><h2 className="mt-7 text-lg font-black">المتاجر المتاحة في هذا القسم</h2>{linksError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">تعذر تحميل المتاجر حالياً.</p> : stores.length ? <div className="mt-3 flex gap-3 overflow-x-auto pb-2">{stores.map((store) => <Link key={store.id} href={`/stores/${store.slug || store.id}`} className="flex w-36 shrink-0 flex-col items-center rounded-2xl border border-[var(--line)] p-3 text-center"><div className="grid h-14 w-14 place-items-center overflow-hidden rounded-xl bg-[#eef5df]">{safeRemoteImage(store.logo_url) ? <Image src={safeRemoteImage(store.logo_url)!} alt="" width={56} height={56} className="h-full w-full object-cover"/> : <span className="text-xl font-black text-[#688d2e]">{displayText(store.business_name).slice(0,1)}</span>}</div><span className="mt-2 line-clamp-2 text-sm font-bold">{displayText(store.business_name)}</span><span className={`mt-2 rounded-full px-2 py-1 text-[10px] font-bold ${store.is_open ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "bg-[var(--surface)] text-[var(--muted)]"}`}>{store.is_open ? "مفتوح للطلبات" : "مغلق مؤقتاً"}</span></Link>)}</div> : <p className="mt-2 text-sm text-[var(--muted)]">لا توجد متاجر معتمدة في هذا القسم حالياً.</p>}<h2 className="mt-8 text-lg font-black">منتجات القسم</h2>{error ? <p className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل المنتجات حالياً.</p> : products.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <p className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد منتجات متاحة في هذا القسم حالياً.</p>}</section>;
}
