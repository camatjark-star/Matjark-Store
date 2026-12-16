import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeRemoteImage } from "@/lib/marketplace";
import { displayText } from "@/lib/localization";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { ProductCard } from "@/components/storefront/product-card";
import type { Product } from "@/lib/marketplace";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> { const { id } = await params; if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) return { title: "المتجر" }; const db = await createClient(); const { data } = await db.from("vendors").select("business_name,description,logo_url").or(`slug.eq.${id},id.eq.${id}`).eq("status", PUBLISHED_VENDOR_STATUS).maybeSingle(); const title = displayText(data?.business_name) || "المتجر"; const description = displayText(data?.description) || `تسوق منتجات ${title} عبر متجرك.`; return { title, description, alternates: { canonical: `/stores/${encodeURIComponent(id)}` }, openGraph: { type: "website", title, description, images: data?.logo_url ? [data.logo_url] : undefined } }; }
export default async function StorePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const { id } = await params; const { q: rawQuery = "" } = await searchParams; const q = rawQuery.trim().replace(/[%,()]/g, " ").slice(0, 80); const db = await createClient();
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) notFound();
  const { data: store } = await db.from("vendors").select("id,slug,business_name,store_address,phone,email,logo_url,banner_url,description,is_open,category:categories!vendors_category_id_fkey(name)").or(`slug.eq.${id},id.eq.${id}`).eq("status", PUBLISHED_VENDOR_STATUS).maybeSingle();
  if (!store) notFound();
  let productQuery = db.from("products").select(PRODUCT_CARD_SELECT).eq("vendor_id", store.id).eq("is_available", true).order("created_at", { ascending: false }).limit(100);
  if (q) productQuery = productQuery.ilike("name->>ar", `%${q}%`);
  const { data, error } = await productQuery;
  const products = (data ?? []) as unknown as Product[];
  const category = Array.isArray(store.category) ? store.category[0] : store.category;
  const storeDescription = displayText(store.description && typeof store.description === "object" ? String((store.description as Record<string, unknown>).ar || (store.description as Record<string, unknown>).en || "") : String(store.description || ""));
  const banner = safeRemoteImage(store.banner_url); const logo = safeRemoteImage(store.logo_url);
  return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8"><header className="relative overflow-hidden rounded-3xl border border-[var(--line)] bg-[#eef5df] p-5 sm:p-8">{banner ? <Image src={banner} alt="" fill sizes="(max-width: 768px) 100vw, 80vw" className="object-cover"/> : null}<div className="relative flex flex-wrap items-center gap-4">{logo ? <Image src={logo} alt="" width={88} height={88} className="h-20 w-20 rounded-2xl border-2 border-white object-cover shadow"/> : <div className="grid h-20 w-20 place-items-center rounded-2xl bg-white text-3xl font-black text-[#688d2e]">{displayText(store.business_name).slice(0, 1)}</div>}<div className={banner ? "rounded-xl bg-white/90 p-3" : ""}><h1 className="text-2xl font-black">{displayText(store.business_name)}</h1><p className="mt-1 text-sm text-[var(--muted)]">{category?.name && typeof category.name === "object" ? displayText(String((category.name as Record<string, unknown>).ar || (category.name as Record<string, unknown>).en || "")) : ""}</p><p className="mt-1 text-xs text-[var(--muted)]">{displayText(store.store_address)}</p>{storeDescription ? <p className="mt-2 max-w-2xl text-sm leading-6">{storeDescription}</p> : null}</div></div></header><h2 className="mt-8 text-xl font-black">منتجات المتجر</h2><form action={`/stores/${store.slug || store.id}`} className="mt-3 flex gap-2"><input name="q" defaultValue={q} placeholder="ابحث في منتجات المتجر" className="min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3 py-3 text-sm"/><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white">بحث</button></form>{error ? <p role="alert" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل المنتجات.</p> : products.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <p className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد منتجات متاحة للعرض.</p>}</section>;
}
