import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { moderateProduct, setProductFeatured } from "@/app/actions";
import { displayText } from "@/lib/localization";
import { DeleteAdminProductButton } from "@/components/admin/delete-product-button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المنتجات", robots: { index: false, follow: false } };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; state?: string; page?: string; deleted?: string; archived?: string; error?: string }> }) {
  const { db } = await requireAdminPermission("catalog.manage");
  const params = await searchParams;
  const q = (params.q || "").trim().slice(0, 80);
  const state = ["all", "available", "hidden", "featured"].includes(params.state || "") ? params.state || "all" : "all";
  const page = Math.max(1, Math.min(1000, Math.trunc(Number(params.page) || 1)));
  const size = 30;
  let query = db.from("products").select("id,vendor_id,name,price,stock_quantity,is_available,is_featured,created_at,vendor:vendors(business_name)", { count: "exact" }).order("created_at", { ascending: false });
  if (q) query = query.or(`name->>ar.ilike.%${q.replace(/[%,()]/g, " ")}%`);
  if (state === "available") query = query.eq("is_available", true);
  if (state === "hidden") query = query.eq("is_available", false);
  if (state === "featured") query = query.eq("is_featured", true);
  const { data, error, count } = await query.range((page - 1) * size, page * size - 1);
  const rows = (data ?? []) as unknown as { id: string; vendor_id: string; name: unknown; price: number; stock_quantity: number; is_available: boolean; is_featured: boolean; vendor: { business_name: string } | { business_name: string }[] | null }[];
  const label = (name: unknown) => displayText(typeof name === "string" ? name : name && typeof name === "object" ? String((name as Record<string, string>).ar || (name as Record<string, string>).en || "منتج") : "منتج");
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  const href = (targetPage: number) => `/admin/products?${new URLSearchParams({ ...(q ? { q } : {}), ...(state !== "all" ? { state } : {}), page: String(targetPage) }).toString()}`;

  return <>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black">المنتجات</h1><p className="mt-1 text-sm text-[var(--muted)]">مراجعة وإدارة المنتجات المنشورة في المتاجر.</p></div><span className="text-xs text-[var(--muted)]">{(count ?? 0).toLocaleString("ar-EG")} منتج</span></div>
    <div className="mt-4 flex flex-wrap gap-2"><Link href="/admin/products/new" className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إضافة منتج</Link><Link href="/admin/products/import-export" className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">استيراد وتصدير المنتجات</Link></div>
    {params.deleted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم حذف المنتج.</p> : null}
    {params.archived ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">المنتج مرتبط بطلبات سابقة، لذا أُخفي بدلاً من حذفه.</p> : null}
    {params.error === "delete" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حذف المنتج.</p> : null}
    <form className="mt-4 grid gap-2 rounded-2xl border border-[var(--line)] p-3 sm:grid-cols-[1fr_12rem_auto]"><input name="q" defaultValue={q} placeholder="بحث بالاسم" className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm" /><select name="state" defaultValue={state} className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"><option value="all">كل المنتجات</option><option value="available">متاحة</option><option value="hidden">مخفية</option><option value="featured">المميزة</option></select><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">تطبيق</button></form>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل المنتجات.</p> : rows.length ? <div className="mt-4 grid gap-2">{rows.map((product) => {
      const store = Array.isArray(product.vendor) ? product.vendor[0]?.business_name : product.vendor?.business_name;
      return <article key={product.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><div className="min-w-0"><Link href={`/admin/products/${product.id}`} className="truncate text-sm font-bold hover:text-[var(--brand-orange)]">{label(product.name)}</Link><p className="mt-1 text-xs text-[var(--muted)]">{displayText(store) || "متجر"} · {formatPrice(Number(product.price))} · المخزون {product.stock_quantity}</p></div><div className="flex flex-wrap gap-2"><Link href={`/admin/products/${product.id}/edit`} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">تعديل</Link><form action={setProductFeatured}><input type="hidden" name="product_id" value={product.id} /><button name="is_featured" value={product.is_featured ? "false" : "true"} className={`rounded-lg border px-3 py-2 text-xs font-bold ${product.is_featured ? "border-[#688d2e] text-[#527424]" : "border-[var(--line)]"}`}>{product.is_featured ? "إزالة من المميزة" : "تمييز"}</button></form><form action={moderateProduct}><input type="hidden" name="product_id" value={product.id} /><button name="is_available" value={product.is_available ? "false" : "true"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{product.is_available ? "إخفاء المنتج" : "إعادة النشر"}</button></form><DeleteAdminProductButton productId={product.id} /></div></article>;
    })}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد منتجات تطابق البحث.</p>}
    <div className="mt-5 flex items-center justify-between text-sm"><span>{page} / {pages}</span><div className="flex gap-2">{page > 1 ? <Link className="rounded-lg border px-3 py-2" href={href(page - 1)}>السابق</Link> : null}{page < pages ? <Link className="rounded-lg border px-3 py-2" href={href(page + 1)}>التالي</Link> : null}</div></div>
  </>;
}
