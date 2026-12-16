import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import type { Product } from "@/lib/marketplace";
import { ProductCard } from "@/components/storefront/product-card";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";

export const metadata: Metadata = { title: "المنتجات", description: "تصفح المنتجات المتاحة في متاجر متجرك.", alternates: { canonical: "/products" } };
export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; discount?: string; page?: string }> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const from = (page - 1) * 24;
  const db = await createClient();
  let query = db.from("products").select(PRODUCT_CARD_SELECT).eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).order(params.sort === "price" ? "price" : "created_at", { ascending: params.sort === "price" }).range(from, from + 23);
  const term = params.q?.trim().replace(/[,%()*."':]/g, " ").slice(0, 80);
  if (term) query = query.or(`name->>ar.ilike.%${term}%,name->>en.ilike.%${term}%,description->>ar.ilike.%${term}%`);
  if (params.discount === "true") query = query.not("discount_price", "is", null);
  const { data, error } = await query;
  let products = (data ?? []) as unknown as Product[];
  if (params.discount === "true") products = products.filter(product => Number(product.discount_price) > 0 && Number(product.discount_price) < Number(product.price));
  return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8"><p className="text-xs font-bold text-[#749a37]">تسوق من المتاجر المحلية</p><h1 className="mt-1 text-2xl font-black">{term ? `نتائج البحث عن «${term}»` : params.discount === "true" ? "العروض والخصومات" : "جميع المنتجات"}</h1><p className="mt-2 text-sm text-[var(--muted)]">منتجات منشورة ومتاحة من متاجر متجرك.</p>{error ? <Status>تعذر تحميل المنتجات. حاول تحديث الصفحة.</Status> : products.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{products.map(product => <ProductCard key={product.id} product={product} />)}</div> : <Status>لا توجد منتجات متاحة وفق هذا الاختيار حالياً.</Status>}{products.length === 24 ? <a className="mx-auto mt-8 block w-fit rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold" href={`/products?page=${page + 1}${term ? `&q=${encodeURIComponent(term)}` : ""}`}>عرض المزيد</a> : null}</section>;
}
function Status({ children }: { children: React.ReactNode }) { return <p role="status" className="mt-6 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-5 py-10 text-center text-sm text-[var(--muted)]">{children}</p>; }

