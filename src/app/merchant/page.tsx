import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { statusLabel } from "@/lib/localization";
import { StoreStatusToggle } from "@/components/merchant/store-status-toggle";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";
export const dynamic = "force-dynamic";
type Stats = Record<string, number>;

export default async function MerchantDashboard() {
  const requestId = crypto.randomUUID();
  const pageStartedAt = monotonicNow();
  const merchantContextStartedAt = monotonicNow();
  const { db, vendor } = await requireMerchant();
  const merchantContextMs = Number((monotonicNow() - merchantContextStartedAt).toFixed(1));
  const to = new Date(); to.setHours(24, 0, 0, 0); const from = new Date(to); from.setDate(from.getDate() - 7);
  const queryDurations: Record<string, number> = {};
  const timedQuery = async <T,>(name: string, query: () => Promise<T> | PromiseLike<T>) => {
    const startedAt = monotonicNow();
    try {
      return await query();
    } finally {
      queryDurations[name] = Number((monotonicNow() - startedAt).toFixed(1));
    }
  };
  const queryFanoutStartedAt = monotonicNow();
  const [{ data: rawStats, error }, { data: orders, error: ordersError }, { data: series, error: seriesError }] = await Promise.all([
    timedQuery("dashboardSummaryRpc", () => db.rpc("get_merchant_dashboard_summary", { p_vendor_id: vendor.id, p_from: from.toISOString(), p_to: to.toISOString() })),
    timedQuery("recentOrders", () => db.from("orders").select("id,order_number,status,total_amount,created_at").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(8)),
    timedQuery("salesSeriesRpc", () => db.rpc("get_merchant_sales_series", { p_vendor_id: vendor.id, p_from: from.toISOString(), p_to: to.toISOString() })),
  ]);
  const queryFanoutMs = Number((monotonicNow() - queryFanoutStartedAt).toFixed(1));
  const stats = (rawStats ?? {}) as Stats; const rows = (series ?? []) as { day: string; order_count: number; delivered_sales: number }[];
  const cards: [string, string, string][] = [
    ["المنتجات", String(stats.products_total ?? 0), "/merchant/products"],
    ["طلبات آخر 7 أيام", String(stats.orders_total ?? 0), "/merchant/orders"],
    ["مبيعات مسلمة آخر 7 أيام", formatPrice(Number(stats.sales_delivered ?? 0)), "/merchant/sales"],
    ["مخزون منخفض", String(stats.products_low_stock ?? 0), "/merchant/inventory"],
  ];
  const max = Math.max(1, ...rows.map((row) => Number(row.delivered_sales)));
  logServerPerformance("matjark_merchant_dashboard", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    return {
      requestId,
      pathname: "/merchant",
      actionName: "MerchantDashboard",
      stageName: "server-component-data",
      outcome: error || ordersError || seriesError ? "loaded-with-query-error" : "loaded",
      errorCategory: error?.code || ordersError?.code || seriesError?.code ? "database_query" : null,
      merchantContextMs,
      queryDurations,
      queryFanoutMs,
      rowCounts: { orders: orders?.length ?? 0, salesDays: rows.length },
      renderTiming: "Server Component pre-return only; complete rendering is measured by the outer Next.js request",
      ...summarizeSupabaseFetches(snapshot),
      supabaseRequests: snapshot.requests,
      serverComponentPreReturnMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    };
  });
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black">نظرة عامة</h1><p className="mt-1 text-sm text-[var(--muted)]">{vendor.business_name} · المؤشرات لآخر 7 أيام.</p></div><Link href="/merchant/products/new" className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إضافة منتج</Link></div>
    {vendor.status === "approved" ? <div className="mt-5"><StoreStatusToggle initialIsOpen={vendor.is_open}/></div> : null}
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر جلب مؤشرات المتجر. تحقق من تطبيق تحديثات قاعدة البيانات.</p> : <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{cards.map(([label, value, href]) => <Link key={label} href={href} className="rounded-2xl border border-[var(--line)] bg-white p-4 hover:border-[var(--brand-green)]"><p className="text-xs font-bold text-[var(--muted)]">{label}</p><p className="mt-2 text-xl font-black">{value}</p></Link>)}</div>}
    <div className="mt-6 rounded-2xl border border-[var(--line)] p-4"><div className="flex items-center justify-between"><h2 className="font-black">مبيعات مسلمة يومية</h2><span className="text-xs text-[var(--muted)]">مبيعات المتجر وحده</span></div><div className="mt-4 flex h-36 items-end gap-2">{rows.map((row) => <div key={row.day} className="flex flex-1 flex-col items-center gap-1"><div title={`${row.day}: ${formatPrice(Number(row.delivered_sales))} · ${row.order_count}`} className="w-full rounded-t bg-[var(--brand-green)]" style={{ height: `${Math.max(4, Number(row.delivered_sales) / max * 105)}px` }}/><span className="text-[10px] text-[var(--muted)]">{new Date(`${row.day}T00:00:00`).getDate()}</span></div>)}</div></div>
    <div className="mt-7 flex items-center justify-between"><h2 className="text-lg font-black">أحدث الطلبات</h2><Link href="/merchant/orders" className="text-sm font-bold text-[var(--brand-orange)]">عرض الكل</Link></div>
    {orders?.length ? <div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[32rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">رقم الطلب</th><th className="p-3">الحالة</th><th className="p-3">المجموع</th><th className="p-3">التاريخ</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-t border-[var(--line)]"><td className="p-3 font-bold">{order.order_number}</td><td className="p-3">{statusLabel(order.status)}</td><td className="p-3">{formatPrice(Number(order.total_amount))}</td><td className="p-3">{new Date(order.created_at).toLocaleDateString("ar-EG")}</td></tr>)}</tbody></table></div> : <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-7 text-center text-sm">لا توجد طلبات بعد.</p>}
  </>;
}
