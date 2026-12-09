import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
export const dynamic = "force-dynamic";
type Stats = Record<string, number>;

export default async function MerchantReportsPage() {
  const { db, vendor } = await requireMerchant(); const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [{ data: total, error }, { data: monthly }] = await Promise.all([
    db.rpc("get_merchant_dashboard_summary", { p_vendor_id: vendor.id, p_from: "2000-01-01T00:00:00.000Z", p_to: new Date(now.getTime() + 86400000).toISOString() }),
    db.rpc("get_merchant_dashboard_summary", { p_vendor_id: vendor.id, p_from: monthStart.toISOString(), p_to: new Date(now.getTime() + 86400000).toISOString() }),
  ]);
  const all = (total ?? {}) as Stats; const current = (monthly ?? {}) as Stats;
  const cards = [["مبيعات مسلمة هذا الشهر", formatPrice(Number(current.sales_delivered ?? 0))], ["مبيعات محصلة هذا الشهر", formatPrice(Number(current.payments_collected ?? 0))], ["الطلبات المكتملة هذا الشهر", String(current.orders_completed ?? 0)], ["الطلبات المكتملة كلياً", String(all.orders_completed ?? 0)], ["منتجات المتجر", String(all.products_total ?? 0)], ["منخفضة المخزون", String(all.products_low_stock ?? 0)]];
  return <><h1 className="text-2xl font-black">تقارير المتجر</h1><p className="mt-2 text-sm text-[var(--muted)]">مبيعات الطلبات المسلمة معروضة منفصلة عن المدفوعات المسجلة كمدفوعة.</p>{error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر جلب التقرير. تأكد من تطبيق تحديث قاعدة البيانات.</p> : <div className="mt-5 grid gap-3 sm:grid-cols-2">{cards.map(([label, value]) => <div key={label} className="rounded-2xl border border-[var(--line)] p-5"><p className="text-sm text-[var(--muted)]">{label}</p><strong className="mt-2 block text-2xl">{value}</strong></div>)}</div>}</>;
}
