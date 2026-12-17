import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { displayText } from "@/lib/localization";
import { formatPrice } from "@/lib/marketplace";
import { financePeriodSearch, resolveFinancePeriod } from "@/lib/finance-period";

export const dynamic = "force-dynamic";

type AccountRow = {
  vendor_id: string;
  business_name: string;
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

const numericFields: (keyof AccountRow)[] = [
  "gross_sales", "order_value", "period_order_value", "period_collected_order_value", "period_sales", "cash_due", "merchant_cash_collected",
  "admin_instapay", "admin_vodafone_cash", "admin_cash_received",
  "platform_commission", "merchant_balance", "paid_out", "reserved",
  "merchant_owes_admin", "refunds",
];

export default async function AdminFinancesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string; error?: string; saved?: string }>;
}) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/finances");
  const params = await searchParams;
  const period = resolveFinancePeriod(params);
  const { data, error } = period
    ? await db.rpc("get_admin_merchant_finance_accounts", { p_from: period.from, p_to: period.to })
    : { data: null, error: new Error("Invalid date range") };
  if (error) {
    console.error("[admin/finances] Failed to load account summary RPC", {
      code: "code" in error && typeof error.code === "string" ? error.code : null,
      message: error.message,
      details: "details" in error ? error.details : null,
      hint: "hint" in error ? error.hint : null,
    });
  }
  const errorCode = error && "code" in error && typeof error.code === "string" ? error.code : null;
  const accounts = (data ?? []) as AccountRow[];
  const totals = Object.fromEntries(numericFields.map((field) => [
    field,
    accounts.reduce((sum, account) => sum + Number(account[field] || 0), 0),
  ])) as Record<(typeof numericFields)[number], number>;
  const detailQuery = period ? financePeriodSearch(period) : "";

  return (
    <>
      <h1 className="text-2xl font-black">الحسابات المالية للمتاجر</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        الحسابات مجمّعة من دفتر التاجر الحالي وبالجنيه المصري وفق سعر الصرف المحفوظ لكل حركة. قيمة البيع تُنسب لتاريخ التسليم،
        والتحصيل لتاريخ تأكيد الدفع، والتسوية لتاريخ قيد الصرف.
      </p>
      {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تنفيذ الإجراء المالي.</p> : null}
      {params.saved ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تسجيل الحركة المالية.</p> : null}

      <form method="get" action="/admin/finances" className="mt-5 grid gap-2 rounded-2xl border p-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="grid gap-1 text-xs font-bold">
          الفترة
          <select name="period" defaultValue={period?.key ?? "last30"} className="rounded-lg border p-2.5 text-sm">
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
        <label className="grid gap-1 text-xs font-bold">من تاريخ<input type="date" name="from" defaultValue={period?.fromDate} className="rounded-lg border p-2.5 text-sm" /></label>
        <label className="grid gap-1 text-xs font-bold">إلى تاريخ<input type="date" name="to" defaultValue={period?.toDate} className="rounded-lg border p-2.5 text-sm" /></label>
        <button className="self-end rounded-lg bg-[var(--ink)] px-4 py-2.5 text-sm font-bold text-white">تطبيق</button>
      </form>

      {period ? (
        <p className="mt-3 text-xs text-[var(--muted)]">
          الفترة: {period.fromDate} — {period.toDate} ({period.label}). COD غير المحصل هو الرصيد المفتوح حالياً لطلبات تم تسليمها في الفترة؛ الحجوزات وأرصدة التجار والديون الحالية تشمل كامل التاريخ. الأرقام التاريخية للتحصيل قبل إضافة قيود التحصيل غير مكتملة حتى اعتماد المطابقة التاريخية.
        </p>
      ) : <p role="alert" className="mt-3 text-sm text-red-700">اختر نطاقاً زمنياً صحيحاً.</p>}

      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">
          تعذر تحميل الحسابات المالية{errorCode ? ` (رمز الخطأ: ${errorCode})` : ""}. {error.message}
          <span className="block mt-1">راجع ترحيلات المالية 0083–0087 وتحديث مخطط قاعدة البيانات.</span>
        </p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="قيمة الطلبات المسلّمة في الفترة" value={totals.period_order_value} />
            <Metric label="تحصيلات العملاء المؤكدة في الفترة" value={totals.period_collected_order_value} />
            <Metric label="مستحقات التجار في الفترة" value={totals.period_sales} />
            <Metric label="قيمة الطلبات المسجّلة بالدفتر" value={totals.order_value} />
            <Metric label="مستحقات التجار بالدفتر (كامل التاريخ)" value={totals.gross_sales} />
            <Metric label="عمولات الفترة" value={totals.platform_commission} />
            <Metric label="COD غير المحصل حالياً لطلبات الفترة" value={totals.cash_due} />
            <Metric label="InstaPay مستلم إدارياً" value={totals.admin_instapay} />
            <Metric label="Vodafone Cash مستلم إدارياً" value={totals.admin_vodafone_cash} />
            <Metric label="COD استلمته الإدارة" value={totals.admin_cash_received} />
            <Metric label="COD حصّله التاجر" value={totals.merchant_cash_collected} />
            <Metric label="صافي أرصدة التجار الحالية (كامل التاريخ)" value={totals.merchant_balance} />
            <Metric label="تسويات صُرفت خلال الفترة" value={totals.paid_out} />
            <Metric label="مبالغ محجوزة حالياً للتسوية" value={totals.reserved} />
            <Metric label="مبالغ مستحقة للإدارة حالياً" value={totals.merchant_owes_admin} />
          </div>

          <h2 className="mt-8 text-lg font-black">حساب كل متجر</h2>
          {accounts.length ? (
            <div className="mt-3 overflow-x-auto rounded-2xl border">
              <table className="min-w-[1180px] w-full border-collapse text-sm">
                <thead className="bg-[var(--surface)] text-right">
                  <tr>{["المتجر","قيمة الطلبات","تحصيل مؤكد","مستحقات المتجر","COD مطلوب","InstaPay إدارة","Vodafone Cash إدارة","العمولة","الرصيد الدفتري","مصروف","على التاجر","التفاصيل"].map((label) => <th key={label} className="whitespace-nowrap p-3 font-bold">{label}</th>)}</tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.vendor_id} className="border-t border-[var(--line)]">
                      <td className="p-3 font-bold">{displayText(account.business_name)}</td>
                      <td className="p-3">{formatPrice(Number(account.period_order_value || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.period_collected_order_value || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.period_sales || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.cash_due || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.admin_instapay || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.admin_vodafone_cash || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.platform_commission || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.merchant_balance || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.paid_out || 0))}</td>
                      <td className="p-3">{formatPrice(Number(account.merchant_owes_admin || 0))}</td>
                      <td className="p-3"><Link className="font-bold text-[var(--brand-orange)]" href={`/admin/finances/${account.vendor_id}?${detailQuery}`}>كشف الحساب</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-3 rounded-xl border border-dashed p-6 text-sm text-[var(--muted)]">لا توجد متاجر.</p>}
        </>
      )}
    </>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <article className="rounded-2xl border p-4"><p className="text-sm text-[var(--muted)]">{label}</p><b className="mt-2 block text-xl">{formatPrice(value)}</b></article>;
}
