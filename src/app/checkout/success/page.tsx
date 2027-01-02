import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PaymentReceiptUpload } from "@/components/account/payment-receipt-upload";
import { paymentMethodLabel } from "@/lib/localization";

export const metadata: Metadata = { title: "تأكيد الطلب", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutSuccessPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { db, user } = await requireUser();
  const { order: orderNumber } = await searchParams;
  const normalized = (orderNumber || "").trim().slice(0, 40);
  const { data: order, error: orderError } = normalized
    ? await db.from("parent_orders").select("id,order_number").eq("customer_id", user.id).eq("order_number", normalized).maybeSingle()
    : { data: null };
  if (orderError) throw orderError;
  const { data: childOrders, error: childOrdersError } = order
    ? await db.from("orders").select("id,order_number").eq("parent_order_id", order.id).eq("customer_id", user.id)
    : { data: [], error: null };
  if (childOrdersError) throw childOrdersError;
  const childOrderIds = (childOrders ?? []).map((child) => child.id);
  const { data: payments, error: paymentsError } = childOrderIds.length
    ? await db.from("payments").select("id,order_id,method,status,receipt_path").in("order_id", childOrderIds)
    : { data: [], error: null };
  if (paymentsError) throw paymentsError;
  const childOrderById = new Map((childOrders ?? []).map((child) => [child.id, child]));
  const transferPayments = (payments ?? []).filter((payment) => ["vodafone_cash", "instapay"].includes(payment.method));
  const receiptResults = await Promise.all(transferPayments.map(async (payment) => {
    if (!payment.receipt_path) return [payment.id, null] as const;
    const { data, error } = await db.storage.from("payment-receipts").createSignedUrl(payment.receipt_path, 300);
    if (error) throw error;
    return [payment.id, data.signedUrl] as const;
  }));
  const receiptUrls = new Map(receiptResults);

  return <section className="mx-auto max-w-2xl px-4 py-16 text-center">
    <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#eef5df] text-3xl font-black text-[#688d2e]" aria-hidden="true">✓</div>
    <h1 className="mt-5 text-3xl font-black">{order ? "تم استلام طلبك" : "تابع طلباتك"}</h1>
    {order ? <p className="mt-3 text-[var(--muted)]">رقم الطلب <b className="text-[var(--ink)]">{order.order_number}</b>. ستجد حالة الطلب والفاتورة في صفحة طلباتي.</p> : <p className="mt-3 text-[var(--muted)]">يمكنك مراجعة طلباتك الحالية والفواتير من حسابك.</p>}
    {transferPayments.some((payment) => ["pending", "failed"].includes(payment.status)) ? <section className="mt-7 rounded-2xl border border-orange-200 bg-orange-50/70 p-4 text-right"><h2 className="font-extrabold">إيصال الدفع الإلكتروني</h2><p className="mt-1 text-sm leading-6 text-[var(--muted)]">تم حفظ الطلب. ارفع صورة إيصال Vodafone Cash أو InstaPay واربطها به، وسيعتمد الدفع إدارياً قبل إرسال الطلب للمورد.</p><div className="mt-3 grid gap-3">{transferPayments.map((payment) => {
      if (!["pending", "failed"].includes(payment.status)) return null;
      const childOrder = childOrderById.get(payment.order_id);
      if (!childOrder) return null;
      return <div key={payment.id} className="rounded-xl border border-orange-200 bg-white p-3"><p className="mb-2 text-sm font-bold">طلب المتجر {childOrder.order_number} · {paymentMethodLabel(payment.method)}</p><PaymentReceiptUpload orderId={payment.order_id} paymentId={payment.id} method={payment.method} status={payment.status} receiptUrl={receiptUrls.get(payment.id) ?? null}/></div>;
    })}</div></section> : null}
    <div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/orders" className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white">عرض طلباتي</Link><Link href="/products" className="rounded-xl border border-[var(--line)] px-5 py-3 font-bold">متابعة التسوق</Link></div>
  </section>;
}
