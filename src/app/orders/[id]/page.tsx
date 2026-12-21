import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoicePreviewButton } from "@/components/account/invoice-preview-button";
import { CustomerDeliveryTracking } from "@/components/maps/delivery-tracking-map";
import { requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";

export default async function CustomerOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, user } = await requireUser();
  const { id } = await params;
  const { data: order, error } = await db.from("orders").select("id,order_number,status,driver_id,payment_method,payment_status,subtotal,discount_amount,tax_amount,delivery_fee,service_fee,tip_amount,total_amount,coupon_code,created_at,notes,customer:profiles!orders_customer_id_fkey(full_name,email,phone),vendor:vendors(business_name,phone,store_address),items:order_items(id,product_name,variant_name,quantity,unit_price,tax_amount,discount_amount,total_amount)").eq("id", id).eq("customer_id", user.id).maybeSingle();
  if (error || !order) notFound();
  const customer = Array.isArray(order.customer) ? order.customer[0] : order.customer;
  const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
  const { data: history } = await db.from("order_status_history").select("old_status,new_status,created_at").eq("order_id", order.id).order("created_at", { ascending: true });
  const items = order.items ?? [];

  return <section className="mx-auto max-w-4xl px-4 py-8">
    <Link href="/orders" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى طلباتي</Link>
    <header className="mt-4 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-black">طلب {order.order_number}</h1><p className="mt-1 text-sm text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {statusLabel(order.status)}</p></div><strong className="text-xl">{formatPrice(Number(order.total_amount))}</strong></header>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <article className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">بيانات العميل</h2><p className="mt-3 text-sm">{customer?.full_name || "عميل"}</p>{customer?.phone ? <p className="mt-1 text-sm">رقم الهاتف: <a href={`tel:${customer.phone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{customer.phone}</a></p> : <p className="mt-1 text-sm text-[var(--muted)]">لم يُضف رقم هاتف إلى الملف الشخصي.</p>}{customer?.email ? <p className="mt-1 break-all text-sm">{customer.email}</p> : null}</article>
      <article className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">المتجر</h2><p className="mt-3 text-sm">{vendor?.business_name || "متجر"}</p>{vendor?.phone ? <p className="mt-1 text-sm">{vendor.phone}</p> : null}{vendor?.store_address ? <p className="mt-1 text-sm">{vendor.store_address}</p> : null}{order.notes ? <p className="mt-3 border-t pt-3 text-sm">ملاحظاتك: {order.notes}</p> : null}</article>
      <article className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">الدفع والإجمالي</h2><dl className="mt-3 grid gap-2 text-sm"><Pair label="طريقة الدفع" value={paymentMethodLabel(order.payment_method)}/><Pair label="حالة الدفع" value={statusLabel(order.payment_status)}/><Pair label="المنتجات" value={formatPrice(Number(order.subtotal))}/><Pair label="الخصم" value={formatPrice(Number(order.discount_amount))}/><Pair label="الضريبة والتوصيل" value={formatPrice(Number(order.tax_amount) + Number(order.delivery_fee))}/><Pair label="الإجمالي" value={formatPrice(Number(order.total_amount))}/></dl></article>
    </div>
    {order.status === "out_for_delivery" && order.driver_id ? <CustomerDeliveryTracking orderId={order.id} /> : null}
    <article className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">المنتجات</h2>{items.length ? <ul className="mt-3 grid gap-2">{items.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm"><span>{typeof item.product_name === "string" ? item.product_name : item.product_name.ar || item.product_name.en || "منتج"}{item.variant_name ? ` · ${item.variant_name}` : ""} × {item.quantity}</span><b>{formatPrice(Number(item.total_amount))}</b></li>)}</ul> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد تفاصيل منتجات محفوظة لهذا الطلب.</p>}<div className="mt-4"><InvoicePreviewButton orderId={order.id} orderNumber={order.order_number} amount={Number(order.total_amount)} subtotal={Number(order.subtotal)} taxAmount={Number(order.tax_amount)} deliveryFee={Number(order.delivery_fee)} discountAmount={Number(order.discount_amount)} couponCode={order.coupon_code} createdAt={order.created_at} items={items} paymentMethod={order.payment_method} paymentStatus={order.payment_status} orderStatus={order.status} serviceFee={Number(order.service_fee)} tipAmount={Number(order.tip_amount)} notes={order.notes} customerName={customer?.full_name} customerEmail={customer?.email} customerPhone={customer?.phone} storeName={vendor?.business_name} storePhone={vendor?.phone} storeAddress={vendor?.store_address} allowDownload /></div></article>
    {history?.length ? <article className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">تحديثات الطلب</h2><ol className="mt-3 grid gap-2">{history.map((event, index) => <li key={`${event.created_at}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm"><span>{event.old_status ? `${statusLabel(event.old_status)} ← ` : ""}{statusLabel(event.new_status)}</span><time className="text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</time></li>)}</ol></article> : null}
  </section>;
}

function Pair({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">{label}</dt><dd className="font-bold">{value}</dd></div>;
}
