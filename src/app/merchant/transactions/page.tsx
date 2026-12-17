import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { resolveFinancePeriod } from "@/lib/finance-period";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";
const pageSize = 50;
const types = ["all", "order_accrual", "cash_due", "payment_collection", "payment_refund", "admin_cash_receipt", "payout", "adjustment", "reversal"];

export default async function MerchantTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; from?: string; to?: string; page?: string }>;
}) {
  const { db, vendor } = await requireMerchant();
  const params = await searchParams;
  const type = types.includes(params.type || "") ? params.type || "all" : "all";
  const period = params.from || params.to
    ? resolveFinancePeriod({ period: "custom", from: params.from, to: params.to })
    : null;
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(params.page) || 1)));
  let query = db.from("merchant_ledger_entries")
    .select("id,order_id,entry_type,gross_amount,commission_amount,net_amount,currency,exchange_rate_to_base,payment_method,collection_party,refund_party,reference,notes,effective_at", { count: "exact" })
    .eq("vendor_id", vendor.id)
    .order("effective_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (type !== "all") query = query.eq("entry_type", type);
  if (params.from || params.to) {
    if (!period) {
      return <p role="alert" className="rounded-xl bg-orange-50 p-4 text-sm">نطاق التاريخ غير صالح. اختر تاريخي البداية والنهاية بشكل صحيح.</p>;
    }
    query = query.gte("effective_at", period.from).lt("effective_at", period.to);
  }
  const { data, error, count } = await query;
  const total = Number(count || 0);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (target: number) => {
    const search = new URLSearchParams();
    if (type !== "all") search.set("type", type);
    if (params.from) search.set("from", params.from);
    if (params.to) search.set("to", params.to);
    if (target > 1) search.set("page", String(target));
    return `/merchant/transactions?${search.toString()}`;
  };

  return (
    <>
      <h1 className="text-2xl font-black">المعاملات المالية</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">حركات متجر {vendor.business_name} فقط، مرتبة حسب تاريخ القيد المحاسبي. لا يمكن تعديل القيود من حساب التاجر.</p>
      <Link href="/merchant/finances" className="mt-2 inline-flex text-sm font-bold text-[var(--brand-orange)]">فتح الملخص وكشف الحساب للفترات</Link>
      <form method="get" action="/merchant/transactions" className="mt-4 grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <select name="type" defaultValue={type} className="rounded-lg border p-2.5">
          <option value="all">كل الحركات</option>
          <option value="order_accrual">استحقاق الطلب</option>
          <option value="cash_due">التزام COD</option>
          <option value="payment_collection">تحصيل مؤكد</option>
          <option value="payment_refund">استرداد</option>
          <option value="admin_cash_receipt">استلام الإدارة لنقد COD</option>
          <option value="payout">تسوية مصروفة</option>
          <option value="adjustment">تعديل موثق</option>
          <option value="reversal">قيد عكسي</option>
        </select>
        <input name="from" type="date" defaultValue={params.from} className="rounded-lg border p-2.5" />
        <input name="to" type="date" defaultValue={params.to} className="rounded-lg border p-2.5" />
        <button className="rounded-lg bg-[var(--ink)] px-4 py-2 font-bold text-white">تصفية</button>
      </form>

      {error ? <p role="alert" className="mt-4 text-sm text-red-700">تعذر تحميل دفتر الحركات.</p> : data?.length ? (
        <div className="mt-4 grid gap-3">
          {data.map((row) => {
            const rate = Number(row.exchange_rate_to_base || 1);
            return (
              <article key={row.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <b>{entryLabel(row.entry_type)}</b>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {new Date(row.effective_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })} · {row.reference || "—"}
                    </p>
                    {row.payment_method ? <p className="mt-1 text-xs text-[var(--muted)]">{paymentMethodLabel(row.payment_method)} · {row.entry_type === "payment_refund" ? `ردّه ${row.refund_party === "admin" ? "الإدارة" : row.refund_party === "merchant" ? "التاجر" : "غير محدد"}` : row.collection_party === "admin" ? "الإدارة" : row.collection_party === "merchant" ? "التاجر" : "—"}</p> : null}
                  </div>
                  <strong>{formatPrice(Number(row.net_amount || 0) * rate)}</strong>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 border-t pt-3 text-xs sm:grid-cols-3">
                  <Pair title="قيمة الحركة" value={formatPrice(Number(row.gross_amount || 0) * rate)} />
                  <Pair title="العمولة" value={formatPrice(Number(row.commission_amount || 0) * rate)} />
                  <Pair title="الصافي" value={formatPrice(Number(row.net_amount || 0) * rate)} />
                </dl>
                {row.notes ? <p className="mt-2 text-xs text-[var(--muted)]">{row.notes}</p> : null}
              </article>
            );
          })}
        </div>
      ) : <p className="mt-5 rounded-xl border border-dashed p-7 text-center text-sm text-[var(--muted)]">لا توجد حركات مطابقة.</p>}

      {total > pageSize ? (
        <div className="mt-5 flex items-center justify-between text-sm">
          <span>صفحة {page} من {pages} · {total} حركة</span>
          <div className="flex gap-2">
            {page > 1 ? <Link className="rounded-lg border px-3 py-2" href={pageHref(page - 1)}>السابق</Link> : null}
            {page < pages ? <Link className="rounded-lg border px-3 py-2" href={pageHref(page + 1)}>التالي</Link> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function Pair({ title, value }: { title: string; value: string }) {
  return <div><dt className="text-[var(--muted)]">{title}</dt><dd className="mt-1 font-bold">{value}</dd></div>;
}

function entryLabel(type: string) {
  return ({
    order_accrual: "استحقاق طلب",
    cash_due: "التزام تحصيل COD",
    payment_collection: "تحصيل مؤكد",
    payment_refund: "استرداد مسجل",
    admin_cash_receipt: "استلام الإدارة لمبلغ نقدي",
    payout: "تسوية مصروفة",
    adjustment: "تعديل موثق",
    reversal: "قيد عكسي",
  } as Record<string, string>)[type] || type;
}
