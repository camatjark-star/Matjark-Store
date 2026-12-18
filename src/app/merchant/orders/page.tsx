import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { updateMerchantOrderStatus } from "@/app/actions";
import { InvoicePreviewButton } from "@/components/account/invoice-preview-button";
import { OrderStatusSubmitButton } from "@/components/orders/order-status-submit-button";
import { OrdersRefreshControl } from "@/components/orders/orders-refresh-control";
import { statusLabel } from "@/lib/localization";
import { getOrderStatusChoices, ORDER_STATUS_OPTIONS } from "@/lib/order-workflow";

export const dynamic = "force-dynamic";
const statuses = ORDER_STATUS_OPTIONS;

export default async function MerchantOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; updated?: string; error?: string }> }) {
  const { db, vendor } = await requireMerchant();
  const params = await searchParams;
  const q = (params.q || "").trim().replace(/[^\p{L}\p{N}-]/gu, " ").slice(0, 80);
  const status = statuses.some((value) => value === params.status) ? params.status! : "all";
  const page = Math.max(1, Math.min(10000, Math.trunc(Number(params.page) || 1)));
  const size = 25;
  let query = db.from("orders").select("id,order_number,status,total_amount,subtotal,tax_amount,delivery_fee,service_fee,tip_amount,discount_amount,coupon_code,created_at,notes,payment_method,payment_status,items:order_items(id,product_name,variant_name,quantity,unit_price,tax_amount,discount_amount,total_amount)", { count: "exact" }).eq("vendor_id", vendor.id).order("created_at", { ascending: false });
  if (q) query = query.ilike("order_number", `%${q}%`);
  if (status !== "all") query = query.eq("status", status);
  const { data, error, count } = await query.range((page - 1) * size, page * size - 1);
  const { data: customerContacts } = data?.length
    ? await db.rpc("get_merchant_order_customer_contacts", { p_order_ids: data.map((order) => order.id) })
    : { data: [] };
  const contactRows = (customerContacts ?? []) as { order_id: string; customer_name: string | null; customer_email: string | null; customer_phone: string | null }[];
  const contactByOrderId = new Map<string, (typeof contactRows)[number]>(contactRows.map((contact) => [contact.order_id, contact]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  const href = (target: number) => `/merchant/orders?${new URLSearchParams({ ...(q ? { q } : {}), ...(status !== "all" ? { status } : {}), page: String(target) }).toString()}`;

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-black">طلبات المتجر</h1>
      <OrdersRefreshControl vendorId={vendor.id}/>
    </div>
    {params.updated ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث حالة الطلب.</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث حالة الطلب. حدّث الصفحة وتأكد من تسلسل الحالة المسموح.</p> : null}
    <form action="/merchant/orders" className="mt-4 grid gap-2 sm:grid-cols-[1fr_12rem_auto_auto]"><input name="q" defaultValue={q} maxLength={80} placeholder="ابحث برقم الطلب" className="min-w-0 rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"/><select name="status" defaultValue={status} className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"><option value="all">كل الحالات</option>{statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">بحث</button><span className="self-center text-xs text-[var(--muted)]">{count ?? 0} طلب</span></form>
    {error ? <p role="status" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل الطلبات.</p> : data?.length ? <div className="mt-5 grid gap-3">{data.map((order) => { const choices = getOrderStatusChoices(order.status); const customer = contactByOrderId.get(order.id); return <article key={order.id} className="rounded-2xl border border-[var(--line)] p-4"><div className="flex flex-wrap justify-between gap-2"><Link className="font-bold text-[var(--brand-orange)]" href={`/merchant/orders/${order.id}`}>{order.order_number}</Link><strong>{formatPrice(Number(order.total_amount))}</strong></div><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {statusLabel(order.status)}</p>{customer?.customer_name || customer?.customer_phone ? <p className="mt-2 text-sm">العميل: {customer.customer_name || "عميل"}{customer.customer_phone ? <> · رقم الهاتف: <a href={`tel:${customer.customer_phone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{customer.customer_phone}</a></> : null}</p> : null}{order.notes ? <p className="mt-2 text-sm">ملاحظة: {order.notes}</p> : null}<InvoicePreviewButton orderId={order.id} orderNumber={order.order_number} amount={Number(order.total_amount)} subtotal={Number(order.subtotal)} taxAmount={Number(order.tax_amount)} deliveryFee={Number(order.delivery_fee)} discountAmount={Number(order.discount_amount)} couponCode={order.coupon_code} createdAt={order.created_at} items={order.items ?? []} paymentMethod={order.payment_method} paymentStatus={order.payment_status} orderStatus={order.status} serviceFee={Number(order.service_fee)} tipAmount={Number(order.tip_amount)} notes={order.notes} customerName={customer?.customer_name} customerEmail={customer?.customer_email} customerPhone={customer?.customer_phone} storeName={vendor.business_name} storePhone={vendor.phone} storeAddress={vendor.store_address} />{choices.length ? <form action={updateMerchantOrderStatus} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="order_id" value={order.id}/><input type="hidden" name="return_to" value={href(page)}/><select name="status" defaultValue="" required aria-label={`اختر مرحلة الطلب لتحديث طلب ${statusLabel(order.status)}`} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm"><option value="" disabled>اختر مرحلة الطلب</option>{ORDER_STATUS_OPTIONS.map((value) => <option key={value} value={value} disabled={!choices.includes(value as (typeof choices)[number])}>{statusLabel(value)}{value === order.status ? " · الحالة الحالية" : ""}</option>)}</select><OrderStatusSubmitButton label="تحديث الحالة" className="rounded-lg bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white"/></form> : null}</article>; })}</div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد طلبات تطابق البحث.</p>}
    {data?.length ? <div className="mt-5 flex items-center justify-between text-sm"><span>{page} / {pages}</span><div className="flex gap-2">{page > 1 ? <Link className="rounded-lg border px-3 py-2" href={href(page - 1)}>السابق</Link> : null}{page < pages ? <Link className="rounded-lg border px-3 py-2" href={href(page + 1)}>التالي</Link> : null}</div></div> : null}
  </>;
}



