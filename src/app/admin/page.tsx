import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { statusLabel } from "@/lib/localization";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow } from "@/lib/performance-diagnostics";
export const dynamic = "force-dynamic";
type Summary = Record<string, number>;
type Search = { period?: string; from?: string; to?: string };

function rangeFor(params: Search) {
  const now = new Date();
  const end = new Date(now); end.setHours(24, 0, 0, 0);
  const start = new Date(end);
  if (params.period === "today") start.setDate(start.getDate() - 1);
  else if (params.period === "30d") start.setDate(start.getDate() - 30);
  else if (params.period === "month") start.setDate(1);
  else if (params.period === "previous-month") { start.setDate(1); start.setMonth(start.getMonth() - 1); end.setDate(1); }
  else if (params.period === "custom" && params.from && params.to) {
    const from = new Date(`${params.from}T00:00:00`); const to = new Date(`${params.to}T00:00:00`); to.setDate(to.getDate() + 1);
    if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && from < to && to <= new Date(end.getTime() + 86400000)) return { start: from, end: to, period: "custom" };
  } else start.setDate(start.getDate() - 7);
  return { start, end, period: params.period || "7d" };
}

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const pageStartedAt = monotonicNow();
  const { db } = await requireAdminPermission("dashboard.view");
  const params = await searchParams; const range = rangeFor(params);
  const queryDurations: Record<string, number> = {};
  const timedQuery = async <T,>(name: string, query: () => Promise<T> | PromiseLike<T>) => {
    const startedAt = monotonicNow();
    try {
      return await query();
    } finally {
      queryDurations[name] = Number((monotonicNow() - startedAt).toFixed(1));
    }
  };
  const [{ data: rawSummary, error: summaryError }, { data: series, error: seriesError }, { data: orders }, { data: applications }] = await Promise.all([
    timedQuery("dashboardSummary", () => db.rpc("get_admin_dashboard_summary", { p_from: range.start.toISOString(), p_to: range.end.toISOString() })),
    timedQuery("salesSeries", () => db.rpc("get_admin_sales_series", { p_from: range.start.toISOString(), p_to: range.end.toISOString() })),
    timedQuery("recentOrders", () => db.from("parent_orders").select("id,order_number,total_amount,created_at").order("created_at", { ascending: false }).limit(8)),
    timedQuery("merchantApplications", () => db.from("merchant_applications").select("id,store_name,status,submitted_at").order("created_at", { ascending: false }).limit(5)),
  ]);
  logServerPerformance("matjark_admin_dashboard", {
    requestId: crypto.randomUUID(),
    queryDurations,
    supabaseRequests: getSupabaseFetchSnapshot(db),
    returnedRows: { salesSeries: series?.length ?? 0, orders: orders?.length ?? 0, applications: applications?.length ?? 0 },
    totalDataMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    hasSummaryError: Boolean(summaryError),
    hasSeriesError: Boolean(seriesError),
  });
  const stats = (rawSummary ?? {}) as Summary; const daily = (series ?? []) as { day: string; order_count: number; delivered_sales: number }[];
  const maxSales = Math.max(1, ...daily.map((row) => Number(row.delivered_sales)));
  const integer = (value: number | undefined) => new Intl.NumberFormat("ar-EG").format(Number(value ?? 0));
  const cards: [string, string, string][] = [
    ["الطلبات", integer(stats.orders_total), "/admin/orders"],
    ["جديدة", integer(stats.orders_new), "/admin/orders"],
    ["قيد التنفيذ", integer(stats.orders_in_progress), "/admin/orders"],
    ["مكتملة", integer(stats.orders_completed), "/admin/orders"],
    ["ملغاة / مرتجعة", integer(stats.orders_cancelled), "/admin/orders"],
    ["مبيعات طلبات مسلمة", formatPrice(Number(stats.sales_delivered ?? 0)), "/admin/reports"],
    ["العملاء", integer(stats.customers_total), "/admin/customers"],
    ["التجار", integer(stats.merchants_total), "/admin/merchants"],
    ["تجار بانتظار المراجعة", integer(stats.merchants_pending), "/admin/merchant-requests"],
    ["متاجر مفتوحة", integer(stats.stores_open), "/admin/stores"],
    ["المنتجات", integer(stats.products_total), "/admin/products"],
    ["منتجات منخفضة / غير متاحة", integer(stats.products_unavailable), "/admin/inventory"],
    ["مدفوعات معلقة", integer(stats.payments_pending), "/admin/payments"],
    ["مبالغ محصلة", formatPrice(Number(stats.payments_collected ?? 0)), "/admin/payments"],
  ];
  const presets = [["today", "اليوم"], ["7d", "آخر 7 أيام"], ["30d", "آخر 30 يوماً"], ["month", "هذا الشهر"], ["previous-month", "الشهر السابق"]];
  return <>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black">نظرة عامة</h1><p className="mt-1 text-sm text-[var(--muted)]">مؤشرات محسوبة مباشرة من بيانات المنصة.</p></div><p className="text-xs text-[var(--muted)]">{range.start.toLocaleDateString("ar-EG")} — {range.end.toLocaleDateString("ar-EG")}</p></div>
    <nav aria-label="فترة التقرير" className="mt-4 flex flex-wrap gap-2">{presets.map(([key, label]) => <Link key={key} href={`/admin?period=${key}`} className={`rounded-full border px-3 py-2 text-xs font-bold ${range.period === key ? "border-[var(--brand-orange)] bg-orange-50 text-[var(--brand-orange)]" : "border-[var(--line)]"}`}>{label}</Link>)}</nav>
    <form action="/admin" className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="period" value="custom"/><label className="grid gap-1 text-xs font-bold">من<input type="date" name="from" required defaultValue={params.from} className="rounded-lg border border-[var(--line)] px-2 py-2"/></label><label className="grid gap-1 text-xs font-bold">إلى<input type="date" name="to" required defaultValue={params.to} className="rounded-lg border border-[var(--line)] px-2 py-2"/></label><button className="rounded-lg bg-[var(--ink)] px-4 py-2 text-sm font-bold text-white">تطبيق</button></form>
    {summaryError ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر حساب المؤشرات. تأكد من تطبيق تحديثات قاعدة البيانات.</p> : <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{cards.map(([label, value, href]) => <Link key={label} href={href} className="rounded-2xl border border-[var(--line)] bg-white p-4 transition hover:border-[var(--brand-orange)]"><p className="text-xs font-bold text-[var(--muted)]">{label}</p><p className="mt-2 text-xl font-black">{value}</p></Link>)}</div>}
    <div className="mt-7 grid gap-5 xl:grid-cols-[1.4fr_1fr]"><section className="rounded-2xl border border-[var(--line)] p-4"><div className="flex items-center justify-between"><h2 className="font-black">المبيعات اليومية</h2><span className="text-xs text-[var(--muted)]">من الطلبات المسلمة</span></div>{seriesError ? <p className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل الرسم.</p> : <div className="mt-5 flex h-44 items-end gap-1 overflow-x-auto">{daily.map((row) => <div key={row.day} className="group flex min-w-4 flex-1 flex-col items-center justify-end gap-1"><div title={`${row.day}: ${formatPrice(Number(row.delivered_sales))} · ${row.order_count}`} className="w-full min-w-2 rounded-t bg-[var(--brand-green)]" style={{ height: `${Math.max(3, Number(row.delivered_sales) / maxSales * 130)}px` }}/><span className="text-[9px] text-[var(--muted)]">{new Date(`${row.day}T00:00:00`).getDate()}</span></div>)}</div>}</section>
      <section className="rounded-2xl border border-[var(--line)] p-4"><div className="flex items-center justify-between"><h2 className="font-black">أحدث طلبات التجار</h2><Link href="/admin/merchant-requests" className="text-xs font-bold text-[var(--brand-orange)]">عرض الكل</Link></div>{applications?.length ? <div className="mt-3 grid gap-2">{applications.map((application) => <div key={application.id} className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface)] p-3 text-sm"><span className="truncate font-bold">{application.store_name}</span><span className="shrink-0 text-xs text-[var(--muted)]">{statusLabel(application.status)}</span></div>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد طلبات جديدة.</p>}</section></div>
      <section className="mt-7"><div className="flex items-center justify-between"><h2 className="text-lg font-black">أحدث الطلبات</h2><Link href="/admin/orders" className="text-sm font-bold text-[var(--brand-orange)]">عرض الكل</Link></div>{orders?.length ? <div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[34rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">رقم الطلب</th><th className="p-3">حالات المتاجر</th><th className="p-3">المجموع</th><th className="p-3">التاريخ</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-t border-[var(--line)]"><td className="p-3 font-bold">{order.order_number}</td><td className="p-3"><Link href={`/admin/orders?q=${encodeURIComponent(order.order_number)}`} className="font-bold text-[var(--brand-orange)]">عرض الشحنات والحالات</Link></td><td className="p-3">{formatPrice(Number(order.total_amount))}</td><td className="p-3">{new Date(order.created_at).toLocaleDateString("ar-EG")}</td></tr>)}</tbody></table></div> : <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-7 text-center text-sm">لا توجد طلبات بعد.</p>}</section>
  </>;
}
