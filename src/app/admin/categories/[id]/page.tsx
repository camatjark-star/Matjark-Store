import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { localized } from "@/lib/marketplace";
import { displayText, statusLabel } from "@/lib/localization";
export const dynamic = "force-dynamic";
export default async function AdminCategoryStoresPage({ params }: { params: Promise<{ id: string }> }) {
 const { id } = await params; const { db } = await requireAdminPermission("catalog.manage");
 const [{ data: category }, { data: rows, error }] = await Promise.all([
  db.from("categories").select("id,name,slug,is_active").eq("id", id).maybeSingle(),
  db.from("vendor_categories").select("vendor_id,vendor:vendors!inner(id,business_name,slug,status,is_open)").eq("category_id", id).limit(500),
 ]);
 if (!category) notFound(); const stores = (rows ?? []).map((row) => Array.isArray(row.vendor) ? row.vendor[0] : row.vendor).filter((store): store is NonNullable<typeof store> => Boolean(store));
 return <><Link href="/admin/categories" className="text-sm font-bold text-[var(--brand-orange)]">الأقسام</Link><h1 className="mt-2 text-2xl font-black">متاجر قسم {localized(category.name)}</h1>{error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل المتاجر المرتبطة.</p> : stores.length ? <div className="mt-5 grid gap-3">{stores.map((store) => <Link key={store.id} href={`/admin/stores/${store.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-4"><div><p className="font-bold">{displayText(store.business_name)}</p><p className="mt-1 text-xs text-[var(--muted)]">{statusLabel(store.status)} · {store.is_open ? "مفتوح" : "مغلق"}</p></div><span className="text-xs font-bold text-[var(--brand-orange)]">عرض المتجر</span></Link>)}</div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد متاجر مرتبطة بهذا القسم.</p>}</>;
}
