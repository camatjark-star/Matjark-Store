import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "تأكيد الطلب", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutSuccessPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { db, user } = await requireUser();
  const { order: orderNumber } = await searchParams;
  const normalized = (orderNumber || "").trim().slice(0, 40);
  const { data: order } = normalized
    ? await db.from("parent_orders").select("order_number").eq("customer_id", user.id).eq("order_number", normalized).maybeSingle()
    : { data: null };

  return <section className="mx-auto max-w-2xl px-4 py-16 text-center">
    <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#eef5df] text-3xl font-black text-[#688d2e]" aria-hidden="true">✓</div>
    <h1 className="mt-5 text-3xl font-black">{order ? "تم استلام طلبك" : "تابع طلباتك"}</h1>
    {order ? <p className="mt-3 text-[var(--muted)]">رقم الطلب <b className="text-[var(--ink)]">{order.order_number}</b>. ستجد حالة الطلب والفاتورة في صفحة طلباتي.</p> : <p className="mt-3 text-[var(--muted)]">يمكنك مراجعة طلباتك الحالية والفواتير من حسابك.</p>}
    <div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/orders" className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white">عرض طلباتي</Link><Link href="/products" className="rounded-xl border border-[var(--line)] px-5 py-3 font-bold">متابعة التسوق</Link></div>
  </section>;
}
