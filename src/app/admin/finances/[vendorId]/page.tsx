import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { recordAdminCodReceipt, setVendorFinanceComponents } from "@/app/actions";
import { requireAdminPermission } from "@/lib/auth";
import { financePeriodSearch, resolveFinancePeriod } from "@/lib/finance-period";
import { displayText, paymentMethodLabel } from "@/lib/localization";
import { formatPrice } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
const pageSize = 50;

type AccountRow = {
  vendor_id: string;
  business_name: string;
  include_tax: boolean;
  include_delivery: boolean;
  include_service_fee: boolean;
  gross_sales: number;
  order_value: number;
  period_order_value: number;
  period_collected_order_value: number;
  period_sales: number;
  cash_due: number;
  merchant_cash_collected: number;
  admin_instapay: number;
  admin_vodafone_cash: number;
  admin_cash_received: number;
  platform_commission: number;
  merchant_balance: number;
  paid_out: number;
  reserved: number;
  merchant_owes_admin: number;
  refunds: number;
};

type Entry = {
  id: string;
  order_id: string | null;
  order_number: string | null;
  settlement_id: string | null;
  settlement_status: string | null;
  settlement_method: string | null;
  entry_type: string;
  display_type: string;
  payment_method: string | null;
  collection_party: string | null;
  refund_party: string | null;
  order_value_base?: number;
  amount_base: number;
  commission_base: number;
  net_base: number;
  currency: string;
  reference: string | null;
  notes: string | null;
  effective_at: string;
  payment_status: string | null;
};

type Statement = {
  opening_balance: number;
  period_change: number;
  closing_balance: number;
  total_count: number;
  page: number;
  items: Entry[];
};

type ReceiptSummary = {
  cod_due_base: number;
  cod_received_base: number;
};

export default async function AdminMerchantFinanceStatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ vendorId: string }>;
  searchParams: Promise<{ period?: string; from?: string; to?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/finances");
  const [{ vendorId }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(vendorId)) notFound();
  const period = resolveFinancePeriod(query);
  if (!period) notFound();
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(query.page) || 1)));
  const [accountsResult, statementResult, receiptsResult] = await Promise.all([
    db.rpc("get_admin_merchant_finance_accounts", { p_from: period.from, p_to: period.to }),
    db.rpc("get_admin_merchant_finance_statement", {
      p_vendor_id: vendorId, p_from: period.from, p_to: period.to, p_page: page, p_page_size: pageSize,
    }),
    db.rpc("get_admin_cod_receipt_summary", { p_vendor_id: vendorId }),
  ]);
  if (accountsResult.error || statementResult.error) {
    console.error("[admin/finances] Failed to load store statement RPCs", {
      vendorId,
      accounts: accountsResult.error && {
        code: accountsResult.error.code,
        message: accountsResult.error.message,
        details: accountsResult.error.details,
        hint: accountsResult.error.hint,
      },
      statement: statementResult.error && {
        code: statementResult.error.code,
        message: statementResult.error.message,
        details: statementResult.error.details,
        hint: statementResult.error.hint,
      },
    });
  }
  const accounts = (accountsResult.data ?? []) as AccountRow[];
  const account = accounts.find((row) => row.vendor_id === vendorId);
  if (!account) notFound();
  const statement = (statementResult.data ?? {}) as Statement;
  const entries = statement.items ?? [];
  const receiptSummaryData = Array.isArray(receiptsResult.data) ? receiptsResult.data[0] : receiptsResult.data;
  const receiptSummary = (receiptSummaryData ?? {}) as ReceiptSummary;
  const pages = Math.max(1, Math.ceil(Number(statement.total_count || 0) / pageSize));
  const queryForPage = (target: number) => `/admin/finances/${vendorId}?${financePeriodSearch(period, target)}`;
  const exports = ["xlsx", "pdf"].map((format) => {
    const url = new URLSearchParams({ vendor_id: vendorId, format, period: period.key });
    if (period.key === "custom") {
      url.set("from", period.fromDate);
      url.set("to", period.toDate);
    }
    return { format, href: `/api/admin/finances/export?${url.toString()}` };
  });

  return (
    <>
      <Link href={`/admin/finances?${financePeriodSearch(period)}`} className="text-sm font-bold text-[var(--brand-orange)]">← الحسابات المالية</Link>
      <h1 className="mt-3 text-2xl font-black">كشف حساب {displayText(account.business_name)}</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        الفترة {period.fromDate} — {period.toDate}. يعتمد البيع على تاريخ التسليم، والتحصيل على تأكيد الدفع،
        والتسوية على تاريخ قيد الصرف.
      </p>
      {query.saved ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">{query.saved === "receipt" ? "تم تسجيل دفعة COD وتوزيعها محاسبياً على الطلبات المستحقة." : "تم حفظ الإعداد المالي للطلبات الجديدة."}</p> : null}
      {query.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تنفيذ التحديث. راجع صلاحياتك والبيانات المدخلة.</p> : null}
      {statementResult.error || accountsResult.error ? (
        <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل كشف الحساب. تحقق من تطبيق ترحيلات المالية 0083–0086؛ رمز RPC: {statementResult.error?.code || accountsResult.error?.code || "غير متاح"}. سجّل الخادم التفاصيل الكاملة.</p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="رصيد بداية الفترة" value={Number(statement.opening_balance || 0)} />
            <Metric label="قيمة الطلبات المسلّمة في الفترة" value={Number(account.period_order_value || 0)} />
            <Metric label="تحصيلات العملاء المؤكدة" value={Number(account.period_collected_order_value || 0)} />
            <Metric label="مستحقات التجار في الفترة" value={Number(account.period_sales || 0)} />
            <Metric label="تغير الرصيد خلال الفترة" value={Number(statement.period_change || 0)} />
            <Metric label="الرصيد النهائي" value={Number(statement.closing_balance || 0)} />
            <Metric label="COD مطلوب تحصيله" value={Number(account.cash_due || 0)} />
            <Metric label="InstaPay مستلم إدارياً" value={Number(account.admin_instapay || 0)} />
            <Metric label="Vodafone Cash مستلم إدارياً" value={Number(account.admin_vodafone_cash || 0)} />
            <Metric label="COD استلمته الإدارة" value={Number(account.admin_cash_received || 0)} />
            <Metric label="COD حصّله التاجر" value={Number(account.merchant_cash_collected || 0)} />
            <Metric label="عمولة المنصة" value={Number(account.platform_commission || 0)} />
            <Metric label="مبالغ صُرفت للتاجر خلال الفترة" value={Number(account.paid_out || 0)} />
            <Metric label="إجمالي الطلبات المسجّل بالدفتر" value={Number(account.order_value || 0)} />
            <Metric label="مبالغ مستحقة على التاجر" value={Number(account.merchant_owes_admin || 0)} />
          </div>

          <section className="mt-7 rounded-2xl border p-4">
            <h2 className="font-extrabold">مكونات استحقاق الطلبات الجديدة</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">أساس العمولة يظل قيمة المنتجات بعد الخصم؛ هذه الخيارات تحدد مكونات مستحق التاجر ولا تعدّل القيود السابقة.</p>
            <form action={setVendorFinanceComponents} className="mt-3 flex flex-wrap items-end gap-4">
              <input type="hidden" name="vendor_id" value={vendorId} />
              <Check name="include_tax" checked={account.include_tax} label="إضافة الضريبة للمستحق" />
              <Check name="include_delivery" checked={account.include_delivery} label="إضافة التوصيل للمستحق" />
              <Check name="include_service_fee" checked={account.include_service_fee} label="إضافة رسوم الخدمة للمستحق" />
              <button className="rounded-lg bg-[var(--ink)] px-4 py-2.5 text-sm font-bold text-white">حفظ للمستقبل</button>
            </form>
          </section>

          {receiptsResult.error ? (
            <p role="alert" className="mt-6 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل إجمالي تحصيلات COD؛ تحقق من تطبيق ترحيل قاعدة البيانات 0084 وتحديث مخطط PostgREST.</p>
          ) : (
            <section className="mt-7 rounded-2xl border p-4">
              <h2 className="text-lg font-black">تسجيل دفعة COD استلمتها الإدارة من التاجر</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">المبالغ المعروضة إجمالية للمتجر؛ أدخل الدفعة مرة واحدة دون فتح الطلبات أو المنتجات واحداً واحداً. يوزّعها النظام تلقائياً على أقدم مستحقات COD غير المحصلة.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Metric label="إجمالي COD المستحق على التاجر" value={Number(receiptSummary.cod_due_base || 0)} />
                <Metric label="إجمالي COD الذي استلمته الإدارة سابقاً" value={Number(receiptSummary.cod_received_base || 0)} />
              </div>
              {Number(receiptSummary.cod_due_base || 0) > 0 ? (
                <form action={recordAdminCodReceipt} className="mt-4 grid gap-3 rounded-xl bg-[var(--surface)] p-3 sm:grid-cols-[1fr_1fr_auto]">
                  <input type="hidden" name="vendor_id" value={vendorId} />
                  <input type="hidden" name="idempotency_key" value={randomUUID()} />
                  <label className="grid gap-1 text-xs font-bold">إجمالي المبلغ المستلم (ج.م)
                    <input name="amount" type="number" min="0.01" max={Number(receiptSummary.cod_due_base)} step="0.01" required className="rounded-lg border bg-white p-2.5 text-sm" />
                  </label>
                  <label className="grid gap-1 text-xs font-bold">مرجع استلام الدفعة
                    <input name="reference" minLength={3} maxLength={160} required className="rounded-lg border bg-white p-2.5 text-sm" />
                  </label>
                  <button className="self-end rounded-lg bg-[var(--ink)] px-4 py-2.5 text-sm font-bold text-white">تسجيل الدفعة</button>
                  <label className="grid gap-1 text-xs font-bold sm:col-span-3">ملاحظة
                    <input name="notes" maxLength={500} className="rounded-lg border bg-white p-2.5 text-sm font-normal" />
                  </label>
                </form>
              ) : <p className="mt-4 rounded-lg bg-[#eef5df] p-3 text-sm">لا توجد مبالغ COD مستحقة للتحصيل من هذا التاجر حالياً.</p>}
            </section>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black">حركات الدفتر ({statement.total_count || 0})</h2>
            <div className="flex gap-2">{exports.map(({ format, href }) => <a key={format} href={href} className="rounded-lg border px-3 py-2 text-sm font-bold">تصدير {format.toUpperCase()}</a>)}</div>
          </div>
          {statementResult.error ? null : entries.length ? (
            <div className="mt-3 overflow-x-auto rounded-2xl border">
              <table className="min-w-[1150px] w-full border-collapse text-sm">
                <thead className="bg-[var(--surface)] text-right">
                  <tr>{["التاريخ","الطلب / المرجع","نوع الحركة","وسيلة الدفع","جهة التحصيل / رد الاسترداد","قيمة الطلب","المبلغ","العمولة","الصافي","حالة التحصيل/التسوية","ملاحظات"].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-t border-[var(--line)] align-top">
                      <td className="whitespace-nowrap p-3">{new Date(entry.effective_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</td>
                      <td className="p-3">{entry.order_number || entry.reference || "—"}<p className="text-xs text-[var(--muted)]">{entry.reference || "—"}</p></td>
                      <td className="p-3">{entry.display_type}</td>
                      <td className="p-3">{entry.payment_method ? paymentMethodLabel(entry.payment_method) : entry.settlement_method || "—"}</td>
                      <td className="p-3">{entry.entry_type === "payment_refund" ? `ردّه ${entry.refund_party === "admin" ? "الإدارة" : entry.refund_party === "merchant" ? "التاجر" : "غير محدد"}` : entry.collection_party === "admin" ? "الإدارة" : entry.collection_party === "merchant" ? "التاجر" : "—"}</td>
                      <td className="p-3">{formatPrice(Number(entry.order_value_base || 0))}</td>
                      <td className="p-3">{formatPrice(Number(entry.amount_base || 0))}</td>
                      <td className="p-3">{formatPrice(Number(entry.commission_base || 0))}</td>
                      <td className="p-3 font-bold">{formatPrice(Number(entry.net_base || 0))}</td>
                      <td className="p-3">{entry.settlement_status || entry.payment_status || "مسجل"}</td>
                      <td className="max-w-64 whitespace-normal p-3">{entry.notes || "—"}</td>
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

function Metric({ label, value }: { label: string; value: number }) {
  return <article className="rounded-2xl border p-4"><p className="text-sm text-[var(--muted)]">{label}</p><b className="mt-2 block text-xl">{formatPrice(value)}</b></article>;
}

function Check({ name, checked, label }: { name: string; checked: boolean; label: string }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={checked} className="h-4 w-4 accent-[var(--brand-orange)]" />{label}</label>;
}
