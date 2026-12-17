import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { reviewPayment, reviewPaymentRefund } from "@/app/actions";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";
const money = (value: number, currency: string) => { try { return new Intl.NumberFormat("ar-EG", { style: "currency", currency }).format(value); } catch { return `${value} ${currency}`; } };
const statuses = ["pending", "paid", "failed", "refunded"];

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ error?: string; status?: string; page?: string }> }) {
  const { db, profile } = await requireAdminPermission("payments.manage");
  const params = await searchParams;
  const status = statuses.includes(params.status || "") ? params.status! : "all";
  const page = Math.max(1, Math.min(10000, Math.trunc(Number(params.page) || 1)));
  const { data, error } = await db.rpc("get_admin_payments_page", { p_status: status, p_page: page, p_page_size: 25 });
  type PaymentEntry = { id: string; order_id: string; order_number: string; order_status: string; method: string; status: string; collection_party: string; refund_party: string | null; collected_at: string | null; amount: number; currency: string; provider_reference: string | null; receipt_path: string | null; receipt_submitted_at: string | null; raw_response: unknown; created_at: string };
  const result = (data ?? {}) as { total_count?: number; items?: PaymentEntry[] };
  const payments = await Promise.all((result.items ?? []).map(async (payment) => {
    if (!payment.receipt_path) return { ...payment, receipt_url: null };
    const { data: signed } = await db.storage.from("payment-receipts").createSignedUrl(payment.receipt_path, 300);
    return { ...payment, receipt_url: signed?.signedUrl ?? null };
  }));
  const count = Number(result.total_count ?? 0);
  const pages = Math.max(1, Math.ceil(count / 25));
  const href = (target: number) => `/admin/payments?${new URLSearchParams({ ...(status !== "all" ? { status } : {}), page: String(target) }).toString()}`;

  return <>
    <h1 className="text-2xl font-black">المدفوعات</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">تُراجع المدفوعات المعلقة من هنا. لتسجيل الاسترداد، نفّذ التحويل خارج المنصة أولاً ثم أدخل مرجعه وسببه؛ تحديث السجل لا ينفّذ تحويل الأموال.</p>
    {params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر تنفيذ الإجراء. تحقق من حالة الدفع والطلب والمرجع ثم أعد المحاولة.</p> : null}
    <form action="/admin/payments" className="mt-4 flex flex-wrap gap-2"><label className="sr-only" htmlFor="payment-status-filter">حالة الدفع</label><select id="payment-status-filter" name="status" defaultValue={status} className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"><option value="all">كل الحالات</option>{statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">تصفية</button><span className="self-center text-xs text-[var(--muted)]">{count ?? 0} دفعة</span></form>
    {error ? <p className="mt-4 text-sm text-red-700">تعذر تحميل المدفوعات.</p> : payments.length ? <div className="mt-5 grid gap-3">{payments.map((payment) => {
      const order = { order_number: payment.order_number, status: payment.order_status };
      const raw = payment.raw_response && typeof payment.raw_response === "object" ? payment.raw_response as Record<string, unknown> : {};
      return <article key={payment.id} className="rounded-2xl border border-[var(--line)] p-4"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-extrabold">{order?.order_number ?? payment.order_id}</h2><p className="mt-1 text-xs text-[var(--muted)]">{paymentMethodLabel(payment.method)} · {statusLabel(order?.status ?? "")} · {new Date(payment.created_at).toLocaleString("ar-EG")}</p>{payment.status === "paid" ? <p className="mt-1 text-xs text-[var(--muted)]">جهة التحصيل: {payment.collection_party === "merchant" ? "التاجر" : "الإدارة"}{payment.collected_at ? ` · ${new Date(payment.collected_at).toLocaleString("ar-EG")}` : ""}</p> : null}</div><div className="text-left"><b>{money(Number(payment.amount), payment.currency)}</b><p className="text-xs text-[var(--muted)]">{statusLabel(payment.status)}</p></div></div>
        {payment.provider_reference ? <p className="mt-2 text-sm">مرجع الدفع: {payment.provider_reference}</p> : null}
        {raw.review_note ? <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm">سبب رفض الدفع: {String(raw.review_note)}</p> : null}
        {raw.refund_reason ? <div className="mt-2 rounded-lg bg-[#eef5df] p-3 text-sm"><p>سبب الاسترداد: {String(raw.refund_reason)}</p><p className="mt-1 text-xs">من ردّ المبلغ: {payment.refund_party === "merchant" ? "التاجر" : "الإدارة"} · مرجع الاسترداد: {String(raw.refund_reference || "—")}</p></div> : null}
        {payment.receipt_url ? <a href={payment.receipt_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold text-[var(--brand-orange)]">فتح إيصال الدفع</a> : null}{payment.status === "pending" ? <form action={reviewPayment} className="mt-3 grid gap-2 rounded-xl bg-[var(--surface)] p-3 sm:grid-cols-[1fr_auto_auto_auto]"><input type="hidden" name="payment_id" value={payment.id}/><input name="reason" maxLength={500} placeholder="سبب الرفض (مطلوب عند الرفض)" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"/>{payment.method === "cash" ? <><label className="grid gap-1 text-xs font-bold">من استلم النقد؟<select name="collection_party" defaultValue="merchant" className="rounded-lg border bg-white px-2 py-2 text-sm"><option value="merchant">التاجر</option><option value="admin">الإدارة</option></select></label><input name="collection_reference" maxLength={160} placeholder="مرجع استلام الإدارة للنقد" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"/></> : null}<button name="payment_status" value="failed" className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">رفض</button><button name="payment_status" value="paid" className="rounded-lg bg-[#698d32] px-4 py-2 text-xs font-bold text-white">اعتماد الدفع</button></form> : null}
        {profile.role === "super_admin" && payment.status === "paid" && (order?.status === "delivered" || order?.status === "cancelled") ? <form action={reviewPaymentRefund} className="mt-3 grid gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><input type="hidden" name="payment_id" value={payment.id}/>{payment.method === "cash" ? <label className="grid gap-1 text-xs font-bold">من ردّ المبلغ فعلياً؟<select name="refund_party" required className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal"><option value="">اختر الجهة</option><option value="merchant">التاجر</option><option value="admin">الإدارة</option></select></label> : <input type="hidden" name="refund_party" value="admin"/>}<label className="grid gap-1 text-xs font-bold">سبب الاسترداد<input name="reason" required maxLength={500} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal"/></label><label className="grid gap-1 text-xs font-bold">مرجع الاسترداد بعد تنفيذه<input name="refund_reference" required maxLength={160} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal"/></label><button className="self-end rounded-lg bg-[var(--ink)] px-4 py-2.5 text-xs font-bold text-white">تسجيل الاسترداد</button></form> : null}
      </article>;
    })}</div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm">لا توجد مدفوعات بهذه الحالة.</p>}
    {payments.length ? <div className="mt-5 flex items-center justify-between text-sm"><span>{page} / {pages}</span><div className="flex gap-2">{page > 1 ? <Link className="rounded-lg border px-3 py-2" href={href(page - 1)}>السابق</Link> : null}{page < pages ? <Link className="rounded-lg border px-3 py-2" href={href(page + 1)}>التالي</Link> : null}</div></div> : null}
  </>;
}
