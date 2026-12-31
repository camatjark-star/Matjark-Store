import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { formatPrice, localized } from "@/lib/marketplace";
import { statusLabel } from "@/lib/localization";

export const metadata: Metadata = { title: "طلباتي", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ placed?: string }> }) {
  const { db, user } = await requireUser();
  const { placed } = await searchParams;
  const { data, error } = await db.from("parent_orders").select("id,order_number,status,total_amount,created_at,orders(id,order_number,status,total_amount,vendor:vendors(business_name),local_store:local_category_stores!orders_local_store_id_fkey(name))")
    .eq("customer_id", user.id).order("created_at", { ascending: false }).limit(50);
  return <section className="mx-auto max-w-4xl px-4 py-8">
    <h1 className="text-2xl font-black">طلباتي</h1>
    {placed ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-4 text-sm font-bold">تم إرسال طلبك رقم {placed} بنجاح.</p> : null}
    {error ? <p className="mt-5 text-sm text-[var(--muted)]">تعذر تحميل الطلبات الآن.</p> : data?.length ? <div className="mt-6 grid gap-3">
      {data.map((order) => <article key={order.id} className="rounded-2xl border border-[var(--line)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-bold">طلب {order.order_number}</p><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleDateString("ar-EG")}</p></div><strong>{formatPrice((order.orders ?? []).reduce((sum, sub) => sum + Number(sub.total_amount), 0))}</strong></div>
        {Array.isArray(order.orders) && order.orders.length ? <ul aria-label="حالة الطلب حسب المتجر" className="mt-3 grid gap-2 border-t border-[var(--line)] pt-3">{order.orders.map((sub: { id: string; order_number: string; status: string; vendor: { business_name: string } | { business_name: string }[] | null; local_store: { name: { ar?: string; en?: string } } | { name: { ar?: string; en?: string } }[] | null }) => {
          const vendor = Array.isArray(sub.vendor) ? sub.vendor[0]?.business_name : sub.vendor?.business_name;
          const localStore = Array.isArray(sub.local_store) ? sub.local_store[0] : sub.local_store;
          const storeName = vendor || (localStore ? localized(localStore.name) : 'متجر');
          return <li key={sub.id} className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]"><span>{storeName} · <Link href={`/orders/${sub.id}`} className="font-bold text-[var(--brand-orange)]">{sub.order_number}</Link> · {statusLabel(sub.status)}</span><Link href={`/account/orders/${sub.id}/invoice`} className="font-bold text-[var(--brand-orange)]">عرض الفاتورة</Link></li>;
        })}</ul> : null}
      </article>)}
    </div> : <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm">لا توجد طلبات بعد. <Link href="/products" className="font-bold text-[var(--brand-orange)]">ابدأ التسوق</Link></div>}
  </section>;
}
