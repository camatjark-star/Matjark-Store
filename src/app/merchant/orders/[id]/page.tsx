import Link from "next/link";
import { notFound } from "next/navigation";
import { updateMerchantOrderStatus } from "@/app/actions";
import { InvoicePreviewButton } from "@/components/account/invoice-preview-button";
import { OrderStatusSubmitButton } from "@/components/orders/order-status-submit-button";
import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, paymentStatusLabel, statusLabel } from "@/lib/localization";
import { getOrderStatusChoices, ORDER_STATUS_OPTIONS } from "@/lib/order-workflow";

export const dynamic = "force-dynamic";

type OrderItem = {
  id: string;
  product_name: Record<string, string> | string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
};

export default async function MerchantOrderDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ updated?: string; error?: string; driver_required?: string }> }) {
  const { db, vendor } = await requireMerchant();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { data: order, error } = await db.from("orders")
    .select("id,order_number,status,delivery_driver_type,driver_id,store_driver_id,payment_method,payment_status,subtotal,discount_amount,tax_amount,delivery_fee,service_fee,tip_amount,total_amount,coupon_code,created_at,notes,items:order_items(id,product_name,variant_name,quantity,unit_price,tax_amount,discount_amount,total_amount)")
    .eq("id", id)
    .eq("vendor_id", vendor.id)
    .maybeSingle();

  if (error || !order) notFound();

  const [{ data: contacts }, { data: history }] = await Promise.all([
    db.rpc("get_merchant_order_customer_contacts", { p_order_ids: [order.id] }),
    db.from("order_status_history").select("old_status,new_status,created_at").eq("order_id", order.id).order("created_at", { ascending: true }),
  ]);
  const contact = (contacts ?? [])[0] as { customer_name: string | null; customer_email: string | null; customer_phone: string | null } | undefined;
  const items = (order.items ?? []) as OrderItem[];
  const choices = getOrderStatusChoices(order.status);

  return <>
    {query.updated ? <p role="status" className="mb-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث حالة الطلب.</p> : null}
    {query.driver_required ? <p role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">{order.delivery_driver_type === "store" ? "عيّن سائقًا نشطًا من متجرك في صفحة التوصيل قبل بدء التسليم." : "ينتظر الطلب إسناد سائق منصة من نظام التوزيع قبل بدء التسليم."}</p> : null}
    {query.error ? <p role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث الحالة. تحقق من تسلسل الحالة المسموح ثم حاول مجددًا.</p> : null}
    <Link href="/merchant/orders" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى الطلبات</Link>
    <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-black">طلب {order.order_number}</h1><p className="mt-1 text-sm text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {statusLabel(order.status)}</p></div>
      <strong className="text-xl">{formatPrice(Number(order.total_amount))}</strong>
    </div>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">بيانات العميل</h2><p className="mt-3 text-sm">{contact?.customer_name || "عميل"}</p>{contact?.customer_phone ? <p className="mt-1 text-sm">رقم الهاتف: <a href={`tel:${contact.customer_phone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{contact.customer_phone}</a></p> : <p className="mt-1 text-sm text-[var(--muted)]">لا يوجد رقم هاتف مسجل.</p>}{contact?.customer_email ? <p className="mt-1 break-all text-sm">{contact.customer_email}</p> : null}{order.notes ? <p className="mt-3 border-t pt-3 text-sm">ملاحظة الطلب: {order.notes}</p> : null}</section>
      <section className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">الدفع والإجمالي</h2><dl className="mt-3 grid gap-2 text-sm"><Pair label="طريقة الدفع" value={paymentMethodLabel(order.payment_method)}/><Pair label="حالة الدفع" value={paymentStatusLabel(order.payment_status)}/><Pair label="قيمة المنتجات" value={formatPrice(Number(order.subtotal))}/><Pair label="الخصم" value={formatPrice(Number(order.discount_amount))}/><Pair label="الضريبة والتوصيل" value={formatPrice(Number(order.tax_amount) + Number(order.delivery_fee))}/><Pair label="الإجمالي" value={formatPrice(Number(order.total_amount))}/></dl></section>
    </div>
    <section className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">المنتجات</h2>{items.length ? <div className="mt-3 grid gap-2">{items.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm"><span>{typeof item.product_name === "string" ? item.product_name : item.product_name.ar || item.product_name.en || "منتج"}{item.variant_name ? ` · ${item.variant_name}` : ""} × {item.quantity}</span><b>{formatPrice(Number(item.total_amount))}</b></div>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد تفاصيل منتجات محفوظة لهذا الطلب.</p>}
      {choices.length ? <form action={updateMerchantOrderStatus} className="mt-4 flex flex-wrap gap-2"><input type="hidden" name="order_id" value={order.id}/><input type="hidden" name="return_to" value={`/merchant/orders/${order.id}`}/><select name="status" defaultValue="" required aria-label={`اختر مرحلة الطلب لتحديث طلب ${statusLabel(order.status)}`} className="min-h-11 rounded-xl border border-[var(--line)] px-3 py-2 text-sm"><option value="" disabled>اختر مرحلة الطلب</option>{ORDER_STATUS_OPTIONS.map((value) => <option key={value} value={value} disabled={!choices.some((choice) => choice === value)}>{statusLabel(value)}{value === order.status ? " · الحالة الحالية" : ""}</option>)}</select><OrderStatusSubmitButton label="تحديث حالة الطلب" className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white"/></form> : null}
      <div className="mt-4"><InvoicePreviewButton orderId={order.id} orderNumber={order.order_number} amount={Number(order.total_amount)} subtotal={Number(order.subtotal)} taxAmount={Number(order.tax_amount)} deliveryFee={Number(order.delivery_fee)} discountAmount={Number(order.discount_amount)} couponCode={order.coupon_code} createdAt={order.created_at} items={items} paymentMethod={order.payment_method} paymentStatus={order.payment_status} orderStatus={order.status} serviceFee={Number(order.service_fee)} tipAmount={Number(order.tip_amount)} notes={order.notes} customerName={contact?.customer_name} customerEmail={contact?.customer_email} customerPhone={contact?.customer_phone} storeName={vendor.business_name} storePhone={vendor.phone} storeAddress={vendor.store_address} storeLogo={vendor.logo_url}/></div>
    </section>
    {history?.length ? <section className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">سجل الحالة</h2><ol className="mt-3 grid gap-2">{history.map((event, index) => <li key={`${event.created_at}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm"><span>{event.old_status ? `${statusLabel(event.old_status)} ← ` : ""}{statusLabel(event.new_status)}</span><time className="text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</time></li>)}</ol></section> : null}
  </>;
}

function Pair({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">{label}</dt><dd className="font-bold">{value}</dd></div>;
}
