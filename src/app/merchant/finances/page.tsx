import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { financePeriodSearch, resolveFinancePeriod } from "@/lib/finance-period";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";
const pageSize = 50;

type Summary = {
  gross_sales?: number;
  commission_total?: number;
  fees_total?: number;
  paid_out?: number;
  reserved?: number;
  balance?: number;
  available?: number;
};

type PeriodSummary = {
  period_order_value?: number;
  period_collected_order_value?: number;
  period_sales?: number;
  period_commission?: number;
  cash_due?: number;
  merchant_cash_collected?: number;
  admin_instapay?: number;
  admin_vodafone_cash?: number;
  admin_cash_received?: number;
  refunds?: number;
};

type Entry = {
  id: string;
  order_number: string | null;
  reference: string | null;
  entry_type: string;
  display_type: string;
  payment_method: string | null;
  collection_party: string | null;
  refund_party: string | null;
  amount_base: number;
  order_value_base?: number;
  commission_base: number;
  net_base: number;
  currency: string;
  effective_at: string;
  payment_status: string | null;
  settlement_status: string | null;
  notes: string | null;
};

type Statement = {
  opening_balance?: number;
  period_change?: number;
  closing_balance?: number;
  total_count?: number;
  items?: Entry[];
};

export default async function MerchantFinancesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string; page?: string }>;
}) {
  const { db, vendor } = await requireMerchant();
  const params = await searchParams;
  const period = resolveFinancePeriod(params);
  if (!period) {
    return <p role="alert" className="rounded-xl bg-orange-50 p-4 text-sm">اختر نطاقاً زمنياً صحيحاً.</p>;
  }
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(params.page) || 1)));
  const [summaryResult, periodResult, statementResult] = await Promise.all([
    db.rpc("get_merchant_finance_summary", { p_vendor_id: vendor.id }),
    db.rpc("get_merchant_finance_period_summary", { p_vendor_id: vendor.id, p_from: period.from, p_to: period.to }),
    db.rpc("get_merchant_finance_statement", {
      p_vendor_id: vendor.id, p_from: period.from, p_to: period.to, p_page: page, p_page_size: pageSize,
    }),
  ]);
  const summary = (Array.isArray(summaryResult.data) ? summaryResult.data[0] : summaryResult.data) as Summary | null;
  const periodSummary = (Array.isArray(periodResult.data) ? periodResult.data[0] : periodResult.data) as PeriodSummary | null;
  const statement = (statementResult.data ?? {}) as Statement;
  const entries = statement.items ?? [];
  const pages = Math.max(1, Math.ceil(Number(statement.total_count || 0) / pageSize));
  const queryForPage = (target: number) => `/merchant/finances?${financePeriodSearch(period, target)}`;
  const exports = ["xlsx", "pdf"].map((format) => {
    const query = new URLSearchParams({ format, period: period.key });
    if (period.key === "custom") {
      query.set("from", period.fromDate);
      query.set("to", period.toDate);
    }
    return { format, href: `/api/merchant/finances/export?${query.toString()}` };
  });

  return (
    <>
      <h1 className="text-2xl font-black">الحسابات المالية</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        تعرض هذه الصفحة دفتر متجر {vendor.business_name} فقط وبالجنيه المصري وفق سعر الصرف المحفوظ لكل حركة.
        البيع بحسب تاريخ التسليم، والتحصيل بحسب تأكيد الدفع، والتسويات بحسب تاريخ قيد الصرف.
      </p>
      {summaryResult.error || periodResult.error || statementResult.error ? (
        <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل بيانات الحساب. تحقق من ترحيل قاعدة البيانات 0083.</p>
      ) : (
        <>
          <form method="get" action="/merchant/finances" className="mt-5 grid gap-2 rounded-2xl border p-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <label className="grid gap-1 text-xs font-bold">
              الفترة
              <select name="period" defaultValue={period.key} className="rounded-lg border p-2.5 text-sm">
                <option value="today">اليوم</option>
                <option value="yesterday">أمس</option>
                <option value="last7">آخر 7 أيام</option>
                <option value="last30">آخر 30 يوماً</option>
                <option value="current_month">الشهر الحالي</option>
                <option value="previous_month">الشهر السابق</option>
                <option value="current_year">السنة الحالية</option>
                <option value="custom">فترة مخصصة</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold">من تاريخ<input type="date" name="from" defaultValue={period.fromDate} className="rounded-lg border p-2.5 text-sm" /></label>
            <label className="grid gap-1 text-xs font-bold">إلى تاريخ<input type="date" name="to" defaultValue={period.toDate} className="rounded-lg border p-2.5 text-sm" /></label>
            <button className="self-end rounded-lg bg-[var(--ink)] px-4 py-2.5 text-sm font-bold text-white">تطبيق</button>
          </form>

          <h2 className="mt-6 text-lg font-black">ملخص الفترة: {period.fromDate} — {period.toDate}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="قيمة الطلبات المسلّمة" value={periodSummary?.period_order_value} />
            <Metric label="تحصيلات العملاء المؤكدة" value={periodSummary?.period_collected_order_value} />
            <Metric label="مستحقات المتجر" value={periodSummary?.period_sales} />
            <Metric label="عمولة المنصة" value={periodSummary?.period_commission} />
            <Metric label="COD غير المحصل حالياً لطلبات الفترة" value={periodSummary?.cash_due} />
            <Metric label="COD حصّله التاجر" value={periodSummary?.merchant_cash_collected} />
            <Metric label="InstaPay استلمته الإدارة" value={periodSummary?.admin_instapay} />
            <Metric label="Vodafone Cash استلمته الإدارة" value={periodSummary?.admin_vodafone_cash} />
            <Metric label="COD استلمته الإدارة" value={periodSummary?.admin_cash_received} />
            <Metric label="الاستردادات المسجلة" value={periodSummary?.refunds} />
            <Metric label="رصيد بداية الفترة" value={statement.opening_balance} />
            <Metric label="تغير الرصيد" value={statement.period_change} />
            <Metric label="الرصيد النهائي" value={statement.closing_balance} />
            <Metric label="رصيد الدفتر الحالي (كامل التاريخ)" value={summary?.balance} />
            <Metric label="مستحق متاح بعد الحجوزات" value={summary?.available} />
          </div>

          <h2 className="mt-8 text-lg font-black">الرصيد والتسويات</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="إجمالي المبيعات بالدفتر" value={summary?.gross_sales} />
            <Metric label="إجمالي عمولات الدفتر" value={summary?.commission_total} />
            <Metric label="تسويات صُرفت" value={summary?.paid_out} />
            <Metric label="مبالغ محجوزة حالياً" value={summary?.reserved} />
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black">كشف الحركات ({statement.total_count || 0})</h2>
            <div className="flex gap-2">{exports.map(({ format, href }) => <a key={format} href={href} className="rounded-lg border px-3 py-2 text-sm font-bold">تصدير {format.toUpperCase()}</a>)}</div>
          </div>
          {entries.length ? (
            <div className="mt-3 overflow-x-auto rounded-2xl border">
              <table className="min-w-[950px] w-full border-collapse text-sm">
                <thead className="bg-[var(--surface)] text-right">
                  <tr>{["التاريخ","الطلب / المرجع","نوع الحركة","وسيلة الدفع","جهة التحصيل / رد الاسترداد","قيمة الطلب","المبلغ","العمولة","الصافي","الحالة"].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-t border-[var(--line)] align-top">
                      <td className="whitespace-nowrap p-3">{new Date(entry.effective_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</td>
                      <td className="p-3">{entry.order_number || entry.reference || "—"}<p className="text-xs text-[var(--muted)]">{entry.reference || "—"}</p></td>
                      <td className="p-3">{entry.display_type || entryLabel(entry.entry_type)}</td>
                      <td className="p-3">{entry.payment_method ? paymentMethodLabel(entry.payment_method) : "—"}</td>
                      <td className="p-3">{entry.entry_type === "payment_refund" ? `ردّه ${entry.refund_party === "admin" ? "الإدارة" : entry.refund_party === "merchant" ? "التاجر" : "غير محدد"}` : entry.collection_party === "admin" ? "الإدارة" : entry.collection_party === "merchant" ? "التاجر" : "—"}</td>
                      <td className="p-3">{formatPrice(Number(entry.order_value_base || 0))}</td>
                      <td className="p-3">{formatPrice(Number(entry.amount_base || 0))}</td>
                      <td className="p-3">{formatPrice(Number(entry.commission_base || 0))}</td>
                      <td className="p-3 font-bold">{formatPrice(Number(entry.net_base || 0))}</td>
                      <td className="p-3">{entry.settlement_status || entry.payment_status || "مسجل"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-3 rounded-xl border border-dashed p-6 text-sm text-[var(--muted)]">لا توجد حركات في الفترة المحددة.</p>}
          {entries.length ? (
            <div className="mt-4 flex items-center justify-between text-sm">
              <span>صفحة {page} من {pages}</span>
              <div className="flex gap-2">
                {page > 1 ? <Link className="rounded-lg border px-3 py-2" href={queryForPage(page - 1)}>السابق</Link> : null}
                {page < pages ? <Link className="rounded-lg border px-3 py-2" href={queryForPage(page + 1)}>التالي</Link> : null}
              </div>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function Metric({ label, value }: { label: string; value?: number }) {
  return <article className="rounded-2xl border p-4"><p className="text-sm text-[var(--muted)]">{label}</p><b className="mt-2 block text-xl">{formatPrice(Number(value || 0))}</b></article>;
}

function entryLabel(type: string) {
  return ({
    order_accrual: "استحقاق طلب",
    cash_due: "تحصيل نقدي مطلوب",
    payment_collection: "تحصيل مؤكد",
    payment_refund: "استرداد",
    admin_cash_receipt: "استلام الإدارة",
    payout: "تسوية مصروفة",
    adjustment: "تعديل موثق",
    reversal: "قيد عكسي",
  } as Record<string, string>)[type] || type;
}
