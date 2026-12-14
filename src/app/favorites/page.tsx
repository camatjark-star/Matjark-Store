import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProductCard } from "@/components/storefront/product-card";
import type { Product } from "@/lib/marketplace";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
export const metadata: Metadata = { title: "المفضلة", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function FavoritesPage() { const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/login?next=/favorites"); const { data, error } = await db.from("favorites").select(`product:products(${PRODUCT_CARD_SELECT})`).eq("user_id", user.id).limit(100); const rows = (data ?? []) as unknown as { product: Product | Product[] | null }[]; const products = rows.map(row => Array.isArray(row.product) ? row.product[0] : row.product).filter((p): p is Product => Boolean(p)); return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8"><h1 className="text-2xl font-black">قائمة المفضلة</h1>{error ? <p role="status" className="mt-5 text-sm text-[var(--muted)]">تعذر تحميل المفضلة حالياً.</p> : products.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{products.map(p => <ProductCard key={p.id} product={p} isFavorite />)}</div> : <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-9 text-center text-sm text-[var(--muted)]">لم تحفظ منتجات بعد. <Link href="/products" className="font-bold text-[var(--brand-orange)]">تصفح المنتجات</Link></div>}</section>; }

