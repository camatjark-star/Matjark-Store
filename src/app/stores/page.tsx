import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { safeRemoteImage } from "@/lib/marketplace";
import { displayText } from "@/lib/localization";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المتاجر", description: "اكتشف المتاجر المحلية المعتمدة وتصفح منتجاتها على متجرك.", alternates: { canonical: "/stores" } };
export default async function StoresPage() {
  const db = await createClient();
  const { data, error } = await db.from("vendors").select("id,slug,business_name,phone,store_address,logo_url,is_open,category:categories!vendors_category_id_fkey(name)").eq("status", PUBLISHED_VENDOR_STATUS).order("business_name").limit(200);
  const nameOf = (value: unknown) => displayText(typeof value === "string" ? value : value && typeof value === "object" ? String((value as Record<string, unknown>).ar || (value as Record<string, unknown>).en || "") : "");
  return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8"><h1 className="text-2xl font-black">اكتشف المتاجر</h1><p className="mt-2 text-sm text-[var(--muted)]">تصفح جميع المتاجر المعتمدة.</p>{error ? <p role="alert" className="mt-5 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل المتاجر.</p> : data?.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{data.map((store) => <Link key={store.id} href={`/stores/${store.slug || store.id}`} className="rounded-2xl border border-[var(--line)] bg-white p-4 transition hover:border-[var(--brand-green)]"><div className="grid h-16 w-16 place-items-center overflow-hidden rounded-2xl bg-[#eef5df] text-2xl font-black text-[#688d2e]">{safeRemoteImage(store.logo_url) ? <Image src={safeRemoteImage(store.logo_url)!} alt="" width={64} height={64} className="h-full w-full object-cover"/> : displayText(store.business_name).slice(0, 1)}</div><p className="mt-3 line-clamp-1 font-extrabold">{displayText(store.business_name)}</p><p className="mt-1 text-xs text-[var(--muted)]">{nameOf(store.category)}</p>{store.phone ? <p dir="ltr" className="mt-2 text-xs font-bold text-[var(--brand-orange)]">{displayText(store.phone)}</p> : null}{store.store_address ? <p className="mt-1 line-clamp-1 text-xs text-[var(--muted)]">{displayText(store.store_address)}</p> : null}<span className={`mt-2 inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${store.is_open ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "bg-[var(--surface)] text-[var(--muted)]"}`}>{store.is_open ? "مفتوح للطلبات" : "مغلق مؤقتاً"}</span></Link>)}</div> : <p className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد متاجر معتمدة حالياً.</p>}</section>;
}
