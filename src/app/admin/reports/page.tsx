import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
export const dynamic = "force-dynamic";
type Stats = Record<string, number>;
export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { db } = await requireAdminPermission("reports.view"); const params = await searchParams; const now = new Date();
  const start = params.from && !Number.isNaN(Date.parse(params.from)) ? new Date(`${params.from}T00:00:00`) : new Date(now.getFullYear(), now.getMonth(), 1);
  const end = params.to && !Number.isNaN(Date.parse(params.to)) ? new Date(`${params.to}T00:00:00`) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  end.setDate(end.getDate() + (params.to ? 1 : 0));
  const [{ data: raw, error }, { data: daily }] = await Promise.all([
    db.rpc("get_admin_dashboard_summary", { p_from: start.toISOString(), p_to: end.toISOString() }),
    db.rpc("get_admin_sales_series", { p_from: start.toISOString(), p_to: end.toISOString() }),
  ]);
  const stats = (raw ?? {}) as Stats;
  const rows = (daily ?? []) as { day: string; order_count: number; delivered_sales: number }[];
  const cards = [["الطلبات الرئيسية", String(stats.orders_total ?? 0)], ["الطلبات المكتملة", String(stats.orders_completed ?? 0)], ["المبيعات المسلمة", formatPrice(Number(stats.sales_delivered ?? 0))], ["المبالغ المحصلة فعلياً", formatPrice(Number(stats.payments_collected ?? 0))], ["المبالغ المعلقة", formatPrice(Number(stats.payments_pending_amount ?? 0))], ["الطلبات الملغاة / المرتجعة", String(stats.orders_cancelled ?? 0)]];
  return <><h1 className="text-2xl font-black">التقارير والتحليل</h1><p className="mt-2 text-sm text-[var(--muted)]">نفصل قيمة الطلبات المسلمة عن المدفوعات المسجلة كمحصلة.</p><form action="/admin/reports" className="mt-4 flex flex-wrap items-end gap-2"><label className="grid gap-1 text-xs font-bold">من<input name="from" type="date" defaultValue={params.from || start.toISOString().slice(0, 10)} required className="rounded-lg border border-[var(--line)] px-2 py-2"/></label><label className="grid gap-1 text-xs font-bold">إلى<input name="to" type="date" defaultValue={params.to || new Date(end.getTime() - 86400000).toISOString().slice(0, 10)} required className="rounded-lg border border-[var(--line)] px-2 py-2"/></label><button className="rounded-lg bg-[var(--ink)] px-4 py-2 text-sm font-bold text-white">تطبيق</button></form>{error ? <p role="alert" className="mt-4 text-sm text-red-700">تعذر حساب التقرير.</p> : <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-3">{cards.map(([name, value]) => <article key={name} className="rounded-2xl border border-[var(--line)] p-4"><p className="text-xs font-bold text-[var(--muted)]">{name}</p><p className="mt-2 text-xl font-black">{value}</p></article>)}</div>}<h2 className="mt-8 text-lg font-black">الأداء اليومي</h2><div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[24rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">اليوم</th><th className="p-3">عدد الطلبات</th><th className="p-3">مبيعات مسلمة</th></tr></thead><tbody>{rows.map((row) => <tr key={row.day} className="border-t border-[var(--line)]"><td className="p-3">{new Date(`${row.day}T00:00:00`).toLocaleDateString("ar-EG")}</td><td className="p-3">{row.order_count}</td><td className="p-3">{formatPrice(Number(row.delivered_sales))}</td></tr>)}</tbody></table></div></>;
}
