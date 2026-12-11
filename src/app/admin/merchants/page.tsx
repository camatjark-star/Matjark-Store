import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { displayText, statusLabel } from "@/lib/localization";
import { toggleVendor } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function AdminMerchantsPage() {
  const { db, profile } = await requireAdminPermission("stores.manage");
  const [{ data: stores, error }, { data: summaries, error: summaryError }, { data: links }] = await Promise.all([
    db.from("vendors").select("id,owner_id,business_name,owner_name,email,phone,status,is_open,created_at,category:categories!vendors_category_id_fkey(name),owner:profiles(full_name,avatar_url)").order("created_at", { ascending: false }).limit(500),
    db.rpc("get_admin_vendor_summary"),
    db.from("vendor_categories").select("vendor_id,category_id,category:categories(name)").limit(5000),
  ]);
  const byId = new Map<string, { vendor_id: string; product_count: number; order_count: number; delivered_sales: number }>((summaries ?? []).map((item: { vendor_id: string; product_count: number; order_count: number; delivered_sales: number }) => [item.vendor_id, item]));
  const categories = new Map<string, string[]>();
  for (const link of links ?? []) {
    const category = Array.isArray(link.category) ? link.category[0] : link.category;
    const name = category?.name;
    const label = typeof name === "string" ? displayText(name) : name && typeof name === "object" ? displayText(String((name as Record<string, unknown>).ar || (name as Record<string, unknown>).en || "")) : "";
    if (label) categories.set(link.vendor_id, [...(categories.get(link.vendor_id) ?? []), label]);
  }
  return <>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black">إدارة التجار</h1><p className="mt-2 text-sm text-[var(--muted)]">بيانات التواصل والحالة ومؤشرات المنتجات والطلبات والمبيعات المسلّمة.</p></div>{profile.role === "super_admin" ? <Link href="/admin/stores/new" className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إضافة متجر لحساب موجود</Link> : null}</div>
    {summaryError ? <p role="status" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحميل مؤشرات التجار.</p> : null}
    {error ? <p role="alert" className="mt-5 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل بيانات التجار.</p> : stores?.length ? <div className="mt-5 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[68rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr>{["التاجر والمتجر","التواصل","القسم","التسجيل","الحالة","المنتجات","الطلبات","المبيعات المسلّمة","الإجراءات"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>{stores.map((store) => {
      const owner = Array.isArray(store.owner) ? store.owner[0] : store.owner;
      const category = Array.isArray(store.category) ? store.category[0] : store.category;
      const stats = byId.get(store.id);
      return <tr key={store.id} className="border-t border-[var(--line)] align-top"><td className="p-3"><Link href={`/admin/stores/${store.id}`} className="font-extrabold text-[var(--brand-orange)]">{displayText(store.business_name)}</Link><p className="mt-1 text-xs text-[var(--muted)]">{displayText(owner?.full_name || store.owner_name)}</p></td><td className="p-3 text-xs"><p>{store.email}</p><p className="mt-1">{store.phone}</p></td><td className="p-3 text-xs">{(categories.get(store.id) ?? [displayText(category?.name)]).filter(Boolean).join("، ") || "—"}</td><td className="p-3 text-xs">{new Date(store.created_at).toLocaleDateString("ar-EG")}</td><td className="p-3 text-xs">{statusLabel(store.status)} · {store.is_open ? "مفتوح" : "مغلق"}</td><td className="p-3">{stats?.product_count ?? 0}</td><td className="p-3">{stats?.order_count ?? 0}</td><td className="p-3">{formatPrice(Number(stats?.delivered_sales ?? 0))}</td><td className="p-3"><form action={toggleVendor}><input type="hidden" name="vendor_id" value={store.id}/><button name="is_open" value={store.is_open ? "false" : "true"} className="whitespace-nowrap rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{store.is_open ? "إغلاق المتجر" : "فتح المتجر"}</button></form></td></tr>;
    })}</tbody></table></div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا يوجد تجار بعد.</p>}
  </>;
}
