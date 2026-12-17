"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Building2, CheckCircle2, Clock3, Grid2X2, List, PauseCircle, Search, Store } from "lucide-react";
import { safeRemoteImage } from "@/lib/marketplace";
import { DeleteAdminStoreButton } from "@/components/admin/delete-admin-store-button";

export type StoreRow = {
  id: string;
  slug: string;
  business_name: string;
  owner_name: string;
  owner_id: string;
  owner_email: string;
  owner_phone: string;
  status: string;
  is_open: boolean;
  logo_url: string | null;
  category_names: string[];
  product_count: number;
  order_count: number;
  created_at: string;
  updated_at: string;
};

export type StoreStats = {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  archived: number;
  suspended: number;
  open: number;
  products: number;
  orders: number;
};

export function statusText(status: string) {
  return ({ approved: "نشط", pending: "قيد المراجعة", rejected: "مرفوض", suspended: "موقوف", archived: "مؤرشف" } as Record<string, string>)[status] ?? status;
}

export function StoresManagement({ stores, stats, page, totalPages, canDelete, notice }: { stores: StoreRow[]; stats: StoreStats; page: number; pageSize: number; totalPages: number; canDelete: boolean; notice?: "deleted" | "linked" | "missing" | "failed" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [view, setView] = useState<"table" | "cards">("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const visible = useMemo(() => stores, [stores]);

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.set("page", "1");
    router.push(`/admin/stores?${params.toString()}`);
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const metrics = [
    { label: "إجمالي المتاجر", value: stats.total, icon: Building2, tone: "orange" },
    { label: "متاجر نشطة", value: stats.approved, icon: CheckCircle2, tone: "green" },
    { label: "قيد المراجعة", value: stats.pending, icon: Clock3, tone: "amber" },
    { label: "موقوفة / مؤرشفة", value: stats.suspended + stats.archived, icon: PauseCircle, tone: "muted" },
    { label: "المنتجات", value: stats.products, icon: Grid2X2, tone: "blue" },
    { label: "الطلبات", value: stats.orders, icon: Store, tone: "purple" },
  ];

  return (
    <div dir="rtl" className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[var(--brand-orange)]">إدارة المنصة</p>
          <h1 className="mt-1 text-3xl font-black">مركز إدارة المتاجر</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">مراقبة المتاجر والملكية والحالات والأداء من مكان واحد.</p>
        </div>
        {notice === "deleted" ? <p role="status" className="rounded-xl bg-[#eef5df] p-3 text-sm">حُذف المتجر وبياناته التابعة التي لا ترتبط بسجلات تاريخية.</p> : null}
        {notice && notice !== "deleted" ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm">{notice === "linked" ? "لم يُحذف المتجر: توجد طلبات أو قيود أو ارتباطات تاريخية. لم تتغير البيانات." : notice === "missing" ? "المتجر غير موجود أو حُذف بالفعل." : "تعذر حذف المتجر. لم يؤكد النظام اكتمال الحذف."}</p> : null}
        <Link href="/admin/stores/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white shadow-sm">
          <Building2 size={17} />إضافة متجر
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--muted)]">{label}</span>
              <span className={`grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface)] text-[var(--ink)]`}><Icon size={16} /></span>
            </div>
            <p className="mt-3 text-2xl font-black">{value.toLocaleString("ar-EG")}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--line)] bg-white p-3 shadow-sm">
        <form onSubmit={(event) => { event.preventDefault(); setParam("q", query); }} className="flex flex-col gap-2 md:flex-row">
          <label className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" size={17} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم المتجر أو المالك أو البريد أو الهاتف"
              className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] pr-10 pl-3 text-sm outline-none focus:border-[var(--brand-orange)]" />
          </label>
          <select value={searchParams.get("status") ?? ""} onChange={(event) => setParam("status", event.target.value)}
            className="min-h-11 rounded-xl border border-[var(--line)] px-3 text-sm">
            <option value="">كل الحالات</option>
            <option value="approved">نشط</option>
            <option value="pending">قيد المراجعة</option>
            <option value="rejected">مرفوض</option>
            <option value="suspended">موقوف</option>
            <option value="archived">مؤرشف</option>
          </select>
          <select value={searchParams.get("sort") ?? "created_at"} onChange={(event) => setParam("sort", event.target.value)}
            className="min-h-11 rounded-xl border border-[var(--line)] px-3 text-sm">
            <option value="created_at">الأحدث</option>
            <option value="business_name">اسم المتجر</option>
            <option value="status">الحالة</option>
          </select>
          <button type="submit" className="min-h-11 rounded-xl bg-[var(--ink)] px-4 text-sm font-bold text-white">بحث</button>
          <div className="flex rounded-xl border border-[var(--line)] p-1">
            <button type="button" aria-label="عرض جدول" onClick={() => setView("table")} className={`grid h-9 w-9 place-items-center rounded-lg ${view === "table" ? "bg-[var(--surface)]" : ""}`}><List size={17} /></button>
            <button type="button" aria-label="عرض بطاقات" onClick={() => setView("cards")} className={`grid h-9 w-9 place-items-center rounded-lg ${view === "cards" ? "bg-[var(--surface)]" : ""}`}><Grid2X2 size={17} /></button>
          </div>
        </form>
      </div>

      {selected.size ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs">
          <strong>تم تحديد {selected.size.toLocaleString("ar-EG")} متجر</strong>
          <form action="/api/admin/stores/bulk-status" method="post" className="flex gap-2">
            {[...selected].map((id) => <input key={id} type="hidden" name="vendor_ids" value={id} />)}
            <select name="status" className="rounded-lg border border-[var(--line)] bg-white px-2 py-1.5"><option value="approved">تفعيل</option><option value="pending">إرجاع للمراجعة</option><option value="rejected">رفض</option></select>
            <button className="rounded-lg bg-[var(--brand-orange)] px-3 py-1.5 font-bold text-white">تطبيق</button>
          </form>
          <button type="button" onClick={() => setSelected(new Set())} className="mr-auto font-bold">إلغاء التحديد</button>
        </div>
      ) : null}

      {view === "cards" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((store) => {
            const logo = safeRemoteImage(store.logo_url);
            return <article key={store.id} className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                {logo ? <Image src={logo} alt="" width={52} height={52} className="h-[52px] w-[52px] rounded-xl object-cover" /> : <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-[var(--surface)]"><Store size={20} /></span>}
                <div className="min-w-0 flex-1"><Link href={`/admin/stores/${store.id}`} className="block truncate font-black hover:text-[var(--brand-orange)]">{store.business_name}</Link><p className="mt-1 truncate text-xs text-[var(--muted)]">{store.owner_name || "بدون مالك"}</p></div>
                <input type="checkbox" checked={selected.has(store.id)} onChange={() => toggleSelected(store.id)} aria-label={`تحديد ${store.business_name}`} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center"><div className="rounded-xl bg-[var(--surface)] p-2"><b>{store.product_count}</b><p className="text-[10px] text-[var(--muted)]">منتج</p></div><div className="rounded-xl bg-[var(--surface)] p-2"><b>{store.order_count}</b><p className="text-[10px] text-[var(--muted)]">طلب</p></div><div className="rounded-xl bg-[var(--surface)] p-2"><b>{store.is_open ? "مفتوح" : "مغلق"}</b><p className="text-[10px] text-[var(--muted)]">الحالة</p></div></div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs"><span className="rounded-full bg-[var(--surface)] px-2 py-1">{statusText(store.status)}</span><Link href={`/admin/stores/${store.id}`} className="font-bold text-[var(--brand-orange)]">فتح الملف ←</Link>{canDelete ? <DeleteAdminStoreButton storeId={store.id} storeName={store.business_name} /> : null}</div>
            </article>;
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--line)] bg-white">
          <table className="w-full min-w-[980px] text-right text-sm">
            <thead className="bg-[var(--surface)] text-xs text-[var(--muted)]"><tr><th className="p-3"><input type="checkbox" aria-label="تحديد الكل" checked={visible.length > 0 && visible.every((store) => selected.has(store.id))} onChange={(event) => setSelected(event.target.checked ? new Set(visible.map((store) => store.id)) : new Set())} /></th><th className="p-3">المتجر</th><th className="p-3">المالك</th><th className="p-3">التصنيفات</th><th className="p-3">الحالة</th><th className="p-3">المنتجات</th><th className="p-3">الطلبات</th><th className="p-3">تاريخ الإنشاء</th><th className="p-3"></th></tr></thead>
            <tbody>{visible.map((store) => {
              const logo = safeRemoteImage(store.logo_url);
              return <tr key={store.id} className="border-t border-[var(--line)]"><td className="p-3"><input type="checkbox" checked={selected.has(store.id)} onChange={() => toggleSelected(store.id)} /></td><td className="p-3"><div className="flex items-center gap-2">{logo ? <Image src={logo} alt="" width={38} height={38} className="h-[38px] w-[38px] rounded-lg object-cover" /> : <span className="grid h-[38px] w-[38px] place-items-center rounded-lg bg-[var(--surface)]"><Store size={15} /></span>}<div><Link href={`/admin/stores/${store.id}`} className="font-bold hover:text-[var(--brand-orange)]">{store.business_name}</Link><p className="mt-1 text-[10px] text-[var(--muted)]">{store.slug}</p></div></div></td><td className="p-3"><p className="font-bold">{store.owner_name || "غير مسجل"}</p><p className="mt-1 text-xs text-[var(--muted)]">{store.owner_email}</p></td><td className="p-3 text-xs">{store.category_names.join("، ") || "غير مصنف"}</td><td className="p-3"><span className="rounded-full bg-[var(--surface)] px-2 py-1 text-xs">{statusText(store.status)}</span></td><td className="p-3">{store.product_count}</td><td className="p-3">{store.order_count}</td><td className="p-3 text-xs text-[var(--muted)]">{new Date(store.created_at).toLocaleDateString("ar-EG")}</td><td className="p-3"><div className="flex flex-wrap items-center gap-2"><Link href={`/admin/stores/${store.id}`} className="text-xs font-bold text-[var(--brand-orange)]">فتح</Link>{canDelete ? <DeleteAdminStoreButton storeId={store.id} storeName={store.business_name} /> : null}</div></td></tr>;
            })}</tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        <button type="button" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))} className="rounded-xl border border-[var(--line)] px-4 py-2 disabled:opacity-40">السابق</button>
        <span className="text-xs text-[var(--muted)]">صفحة {page} من {totalPages}</span>
        <button type="button" disabled={page >= totalPages} onClick={() => setParam("page", String(page + 1))} className="rounded-xl border border-[var(--line)] px-4 py-2 disabled:opacity-40">التالي</button>
      </div>
    </div>
  );
}
