import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, paymentStatusLabel, statusLabel } from "@/lib/localization";
import { t } from "@/i18n";

export const dynamic = "force-dynamic";
const pageSize = 25;
const statuses = ["pending", "accepted", "preparing", "ready", "out_for_delivery", "delivered", "cancelled", "refunded"];
const paymentMethods = ["cash", "cash_on_delivery", "bank_transfer", "card", "online", "instapay", "vodafone_cash", "apple_pay", "google_pay"];
type Stats = Record<string, number>;

function validDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00.000Z")));
}

export default async function MerchantSalesPage({ searchParams }: { searchParams: Promise<{ page?: string; from?: string; to?: string; status?: string; payment_method?: string }> }) {
  const { db, vendor } = await requireMerchant();
  const params = await searchParams;
  const page = Math.min(100000, Math.max(1, Number.isInteger(Number(params.page)) ? Number(params.page) : 1));
  const from = validDate(params.from) ? params.from : "2000-01-01";
  const to = validDate(params.to) ? params.to : new Date().toISOString().slice(0, 10);
  const fromDate = new Date(from + "T00:00:00.000Z");
  const toDate = new Date(to + "T00:00:00.000Z");
  if (fromDate > toDate) fromDate.setTime(toDate.getTime());
  toDate.setUTCDate(toDate.getUTCDate() + 1);
  const status = statuses.includes(params.status ?? "") ? params.status! : null;
  const method = paymentMethods.includes(params.payment_method ?? "") ? params.payment_method! : null;
  const query = db.from("orders")
    .select("id,order_number,status,subtotal,tax_amount,total_amount,created_at,payment_status,payment_method", { count: "exact" })
    .eq("vendor_id", vendor.id)
    .gte("created_at", fromDate.toISOString())
    .lt("created_at", toDate.toISOString())
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (status) query.eq("status", status);
  if (method) query.eq("payment_method", method);
  const [{ data: report, error: reportError }, { data: rows, count, error }] = await Promise.all([
    db.rpc("get_merchant_sales_report", { p_vendor_id: vendor.id, p_from: fromDate.toISOString(), p_to: toDate.toISOString(), p_status: status, p_payment_method: method }),
    query,
  ]);
  const stats = (report ?? {}) as Stats;
  const totalRows = count ?? 0;
  const pages = Math.max(1, Math.ceil(totalRows / pageSize));
  const makeHref = (targetPage: number) => {
    const next = new URLSearchParams({ page: String(targetPage), from, to });
    if (status) next.set("status", status);
    if (method) next.set("payment_method", method);
    return "/merchant/sales?" + next.toString();
  };

  return <>
    <h1 className="text-2xl font-black">{t("sales.title")}</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">{t("sales.description")}</p>
    <form action="/merchant/sales" method="get" className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="grid gap-1 text-xs font-bold">{t("sales.dateFrom")}<input name="from" type="date" defaultValue={from} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"/></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.dateTo")}<input name="to" type="date" defaultValue={to} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"/></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.orderStatus")}<select name="status" defaultValue={status ?? ""} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"><option value="">{t("sales.allStatuses")}</option>{statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-bold">{t("sales.paymentMethod")}<select name="payment_method" defaultValue={method ?? ""} className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 text-sm"><option value="">{t("sales.allMethods")}</option>{paymentMethods.map((value) => <option key={value} value={value}>{paymentMethodLabel(value)}</option>)}</select></label>
      <button className="min-h-10 self-end rounded-lg bg-[var(--ink)] px-4 text-sm font-bold text-[var(--canvas)]">{t("sales.apply")}</button>
    </form>
    {reportError ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">{t("sales.reportError")}</p> : <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl bg-[var(--accent-soft)] p-5"><p className="text-sm">{t("sales.confirmed")}</p><strong className="mt-1 block text-2xl">{formatPrice(Number(stats.sales_confirmed ?? 0))}</strong></div>
      <div className="rounded-2xl border border-[var(--line)] p-5"><p className="text-sm">{t("sales.paidOrders")}</p><strong className="mt-1 block text-2xl">{formatPrice(Number(stats.payments_collected ?? 0))}</strong></div>
    </div>}
    <div className="mt-7 flex flex-wrap items-end justify-between gap-2"><h2 className="text-lg font-black">{t("sales.orders")}</h2><p className="text-sm text-[var(--muted)]">{t("sales.orderCountSummary", { values: { count: totalRows.toLocaleString("ar-EG"), page, pages } })}</p></div>
    {error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-4 text-sm">{t("sales.ordersError")}</p> : rows?.length ? <div className="mt-3 grid gap-2">{rows.map((order) => <Link href={"/merchant/orders/" + order.id} key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] p-3 text-sm hover:border-[var(--brand-orange)]"><span className="min-w-0"><b>{order.order_number}</b> · {statusLabel(order.status)} · {paymentStatusLabel(order.payment_status)} · {paymentMethodLabel(order.payment_method)}</span><span className="font-bold">{formatPrice(Number(order.total_amount))}</span></Link>)}</div> : <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">{t("sales.noMatches")}</p>}
    <nav aria-label="صفحات الطلبات" className="mt-4 flex items-center justify-between gap-3 text-sm">
      {page > 1 ? <Link href={makeHref(page - 1)} className="rounded-lg border border-[var(--line)] px-4 py-2 font-bold">{t("sales.previous")}</Link> : <span/>}
      {page < pages ? <Link href={makeHref(page + 1)} className="rounded-lg border border-[var(--line)] px-4 py-2 font-bold">{t("sales.next")}</Link> : <span/>}
    </nav>
  </>;
}
