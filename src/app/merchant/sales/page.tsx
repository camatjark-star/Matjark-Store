import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentStatusLabel, statusLabel } from "@/lib/localization";
export const dynamic = "force-dynamic";
type Stats = Record<string, number>;
export default async function MerchantSalesPage() {
  const { db, vendor } = await requireMerchant(); const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const [{ data: raw, error }, { data: rows }] = await Promise.all([
    db.rpc("get_merchant_dashboard_summary", { p_vendor_id: vendor.id, p_from: "2000-01-01T00:00:00.000Z", p_to: tomorrow.toISOString() }),
    db.from("orders").select("id,order_number,status,subtotal,tax_amount,total_amount,created_at,payment_status").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(100),
  ]);
  const stats = (raw ?? {}) as Stats;
  return <><h1 className="text-2xl font-black">مبيعات المتجر</h1><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-[#eef5df] p-5"><p className="text-sm">مبيعات الطلبات المسلمة كلياً</p><strong className="mt-1 block text-2xl">{formatPrice(Number(stats.sales_delivered ?? 0))}</strong></div><div className="rounded-2xl border border-[var(--line)] p-5"><p className="text-sm">مدفوعات مسجلة كمدفوعة</p><strong className="mt-1 block text-2xl">{formatPrice(Number(stats.payments_collected ?? 0))}</strong></div></div>{error ? <p role="alert" className="mt-4 text-sm text-red-700">تعذر جلب ملخص المبيعات.</p> : null}<h2 className="mt-7 text-lg font-black">آخر 100 طلب</h2>{rows?.length ? <div className="mt-3 grid gap-2">{rows.map((order) => <div key={order.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-[var(--line)] p-3 text-sm"><span>{order.order_number} · {statusLabel(order.status)} · {paymentStatusLabel(order.payment_status)}</span><span>{formatPrice(Number(order.total_amount))}</span></div>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد طلبات بعد.</p>}</>;
}
