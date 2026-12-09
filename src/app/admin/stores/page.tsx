import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { displayText, statusLabel } from "@/lib/localization";
export const dynamic = "force-dynamic";
export default async function AdminStoresPage() {
 const { db, profile } = await requireAdminPermission("stores.manage");
 const [{ data: stores, error }, { data: links }] = await Promise.all([
  db.from("vendors").select("id,slug,business_name,owner_name,status,is_open,created_at").order("created_at", { ascending: false }).limit(500),
  db.from("vendor_categories").select("vendor_id,category_id,category:categories(name)").limit(2000),
 ]);
 const groups = new Map<string, string[]>(); for (const row of links ?? []) { const category = Array.isArray(row.category) ? row.category[0] : row.category; const name = category?.name; const label = typeof name === "string" ? displayText(name) : name && typeof name === "object" ? displayText(String((name as Record<string, unknown>).ar || (name as Record<string, unknown>).en || "")) : ""; groups.set(row.vendor_id, [...(groups.get(row.vendor_id) ?? []), label]); }
 return <><h1 className="text-2xl font-black">إدارة المتاجر</h1>{profile.role === "super_admin" ? <Link href="/admin/stores/new" className="mb-3 inline-flex rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إضافة متجر</Link> : null}<p className="mt-2 text-sm text-[var(--muted)]">المتاجر المسجلة وربطها بالأقسام الرئيسية.</p>{error ? <p role="alert" className="mt-5 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل المتاجر. تأكد من تطبيق ترحيل ربط المتاجر بالأقسام.</p> : stores?.length ? <div className="mt-5 grid gap-3">{stores.map((store) => <Link key={store.id} href={`/admin/stores/${store.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] p-4 hover:border-[var(--brand-green)]"><div><p className="font-extrabold">{displayText(store.business_name)}</p><p className="mt-1 text-xs text-[var(--muted)]">{displayText(store.owner_name)} · {statusLabel(store.status)} · {store.is_open ? "مفتوح" : "مغلق"}</p><p className="mt-1 text-xs text-[var(--muted)]">{(groups.get(store.id) ?? []).join("، ") || "غير مربوط بقسم"}</p></div><span className="text-xs font-bold text-[var(--brand-orange)]">إدارة المتجر ←</span></Link>)}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد متاجر مسجلة بعد.</p>}</>;
}
