import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";
import { t } from "@/i18n";

export const dynamic = "force-dynamic";
type Stats = Record<string, number>;
const statuses = ["pending", "accepted", "preparing", "ready", "out_for_delivery", "delivered", "cancelled", "refunded"];
const paymentMethods = ["cash", "cash_on_delivery", "bank_transfer", "card", "online", "instapay", "vodafone_cash", "apple_pay", "google_pay"];
function validDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00.000Z")));
}

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; store?: string; status?: string; payment_method?: string }> }) {
  const { db } = await requireAdminPermission("reports.view");
  const params = await searchParams;
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const from = validDate(params.from) ? params.from : startOfMonth.toISOString().slice(0, 10);
  const to = validDate(params.to) ? params.to : now.toISOString().slice(0, 10);
  const start = new Date(from + "T00:00:00.000Z");
  const end = new Date(to + "T00:00:00.000Z");
  if (start > end) start.setTime(end.getTime());
  end.setUTCDate(end.getUTCDate() + 1);
  const storeId = params.store && /^[0-9a-f-]{36}$/i.test(params.store) ? params.store : null;
  const status = statuses.includes(params.status ?? "") ? params.status! : null;
  const method = paymentMethods.includes(params.payment_method ?? "") ? params.payment_method! : null;
  const [{ data: raw, error }, { data: daily, error: seriesError }, { data: stores }] = await Promise.all([
    db.rpc("get_admin_sales_summary", { p_from: start.toISOString(), p_to: end.toISOString(), p_vendor_id: storeId, p_status: status, p_payment_method: method }),
    db.rpc("get_admin_sales_series_filtered", { p_from: start.toISOString(), p_to: end.toISOString(), p_vendor_id: storeId, p_status: status, p_payment_method: method }),
    db.from("vendors").select("id,business_name").order("business_name").limit(500),
  ]);
  const stats = (raw ?? {}) as Stats;
  const rows = (daily ?? []) as { day: string; order_count: number; confirmed_sales: number }[];
  const cards = [
    [t("sales.matchingOrders"), String(stats.orders_total ?? 0)],
    [t("sales.completedPaid"), String(stats.orders_completed ?? 0)],
    [t("sales.confirmed"), formatPrice(Number(stats.sales_confirmed ?? 0))],
    [t("sales.paidOrders"), formatPrice(Number(stats.payments_collected ?? 0))],
    [t("sales.canceledOrRefunded"), String(stats.orders_cancelled ?? 0)],
  ];
  return <>
    <h1 className="text-2xl font-black">{t("sales.adminTitle")}</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">{t("sales.adminDescription")}</p>
    <form action="/admin/reports" method="get" className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="grid gap-1 text-xs font-bold">{t("sales.dateFrom")}<input name="from" type="date" defaultValue={from} required className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"/></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.dateTo")}<input name="to" type="date" defaultValue={to} required className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"/></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.store")}<select name="store" defaultValue={storeId ?? ""} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"><option value="">{t("sales.allStores")}</option>{(stores ?? []).map((store) => <option key={store.id} value={store.id}>{store.business_name}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.orderStatus")}<select name="status" defaultValue={status ?? ""} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"><option value="">{t("sales.allStatuses")}</option>{statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.paymentMethod")}<select name="payment_method" defaultValue={method ?? ""} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"><option value="">{t("sales.allMethods")}</option>{paymentMethods.map((value) => <option key={value} value={value}>{paymentMethodLabel(value)}</option>)}</select></label>
      <button className="min-h-10 rounded-lg bg-[var(--ink)] px-4 text-sm font-bold text-[var(--canvas)] sm:col-span-2 lg:col-span-1">{t("sales.applyFilters")}</button>
    </form>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">{t("sales.accessError")}</p> : <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([name, value]) => <article key={name} className="rounded-2xl border border-[var(--line)] p-4"><p className="text-xs font-bold text-[var(--muted)]">{name}</p><p className="mt-2 text-xl font-black">{value}</p></article>)}</div>}
    <h2 className="mt-8 text-lg font-black">{t("sales.dailyPerformance")}</h2>
    {seriesError ? <p role="alert" className="mt-3 text-sm text-red-700">{t("sales.seriesError")}</p> : <div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[24rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">{t("sales.day")}</th><th className="p-3">{t("sales.orderCount")}</th><th className="p-3">{t("sales.confirmedSales")}</th></tr></thead><tbody>{rows.map((row) => <tr key={row.day} className="border-t border-[var(--line)]"><td className="p-3">{new Date(row.day + "T00:00:00Z").toLocaleDateString("ar-EG")}</td><td className="p-3">{row.order_count.toLocaleString("ar-EG")}</td><td className="p-3">{formatPrice(Number(row.confirmed_sales))}</td></tr>)}</tbody></table></div>}
  </>;
}
