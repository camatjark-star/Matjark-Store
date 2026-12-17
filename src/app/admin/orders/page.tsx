import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { setAdminOrderStatus } from "@/app/actions";
import { InvoicePreviewButton } from "@/components/account/invoice-preview-button";
import { OrderStatusSubmitButton } from "@/components/orders/order-status-submit-button";
import { DeleteAdminOrderButton } from "@/components/admin/delete-admin-order-button";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";
import { getOrderStatusChoices, ORDER_STATUS_OPTIONS } from "@/lib/order-workflow";

export const dynamic = "force-dynamic";
type CustomerContact = { order_id: string; customer_name: string | null; customer_email: string | null; customer_phone: string | null };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; updated?: string; error?: string; deleted?: string; delete_error?: string }> }) {
  const { db, profile } = await requireAdminPermission("orders.manage");
  const canViewReceipts = profile.role === "super_admin"
    || (await db.rpc("has_staff_permission", { p_permission: "payments.manage" })).data === true;
  const params = await searchParams;
  const q = (params.q || "").trim().replace(/[^\p{L}\p{N}-]/gu, " ").slice(0, 80);
  const page = Math.max(1, Math.min(10000, Math.trunc(Number(params.page) || 1)));
  const size = 20;
  let query = db.from("parent_orders").select("id,order_number,status,total_amount,subtotal,tax_amount,delivery_fee,created_at,customer:profiles(full_name,email,phone),child_orders:orders(id,order_number,status,payment_status,payment_method,total_amount,subtotal,tax_amount,delivery_fee,service_fee,tip_amount,discount_amount,coupon_code,created_at,notes,vendor:vendors(business_name,phone,store_address),items:order_items(id,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount),payments(id,receipt_path))", { count: "exact" }).order("created_at", { ascending: false });
  if (q) query = query.ilike("order_number", `%${q}%`);
  const { data, error, count } = await query.range((page - 1) * size, page * size - 1);
  const childOrderIds = (data ?? []).flatMap((parent) => (parent.child_orders ?? []).map((child) => child.id));
  const { data: customerContacts, error: customerContactsError } = childOrderIds.length
    ? await db.rpc("get_admin_order_customer_contacts", { p_order_ids: childOrderIds })
    : { data: [], error: null };
  if (customerContactsError) throw customerContactsError;
  const customerContactRows = (customerContacts ?? []) as CustomerContact[];
  const customerContactByOrderId = new Map<string, CustomerContact>(customerContactRows.map((contact) => [contact.order_id, contact]));
  const receiptPairs = canViewReceipts ? await Promise.all((data ?? []).flatMap((parent) => (parent.child_orders ?? []).map(async (child) => {
    const payment = Array.isArray(child.payments) ? child.payments[0] : child.payments;
    if (!payment?.receipt_path) return [child.id, null] as const;
    const { data: signed } = await db.storage.from("payment-receipts").createSignedUrl(payment.receipt_path, 300);
    return [child.id, signed?.signedUrl ?? null] as const;
  }))) : [];
  const receiptUrls = new Map(receiptPairs);
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  const href = (target: number) => `/admin/orders?${new URLSearchParams({ ...(q ? { q } : {}), page: String(target) }).toString()}`;

  return <>
    <h1 className="text-2xl font-black">الطلبات</h1>
    {params.updated ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث حالة الطلب وإشعار العميل.</p> : null}
    {params.deleted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">حُذف الطلب المحدد والدفعات غير المؤكدة المرتبطة به.</p> : null}
    {params.delete_error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">{params.delete_error === "linked" ? "لم يُحذف الطلب: توجد دفعة مؤكدة أو إيصال أو سجل مالي/تشغيلي مرتبط به." : params.delete_error === "missing" ? "الطلب غير موجود أو حُذف بالفعل." : "تعذر حذف الطلب. لم يؤكد النظام اكتمال الحذف."}</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث الحالة. تحقق من صلاحية الإدارة وتسلسل الحالة المسموح.</p> : null}
    <p className="mt-2 text-sm text-[var(--muted)]">الطلب الرئيسي يظهر مع الطلبات الفرعية لكل متجر. التحديثات تتبع تسلسل الحالة في قاعدة البيانات.</p>
    <form action="/admin/orders" className="mt-4 flex flex-wrap gap-2"><input name="q" defaultValue={q} maxLength={80} placeholder="ابحث برقم الطلب" className="min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"/><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">بحث</button><span className="self-center text-xs text-[var(--muted)]">{count ?? 0} طلب</span></form>
    {error ? <p role="alert" className="mt-4 text-sm text-red-700">تعذر تحميل الطلبات.</p> : data?.length ? <div className="mt-5 grid gap-4">{data.map((parent) => { const customer = Array.isArray(parent.customer) ? parent.customer[0] : parent.customer; const firstChild = parent.child_orders?.[0]; const contact = firstChild ? customerContactByOrderId.get(firstChild.id) : undefined; const customerName = contact?.customer_name || customer?.full_name; const customerEmail = contact?.customer_email || customer?.email; const customerPhone = contact?.customer_phone || customer?.phone; return <article key={parent.id} className="overflow-hidden rounded-2xl border border-[var(--line)]"><header className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface)] p-4"><div><h2 className="font-black">{parent.order_number}</h2><p className="mt-1 text-xs text-[var(--muted)]">{customerName || customerEmail || "عميل"} · {new Date(parent.created_at).toLocaleString("ar-EG")}{customerPhone ? <> · رقم الهاتف: <a href={`tel:${customerPhone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{customerPhone}</a></> : null}</p></div><div className="text-left"><p className="text-xs text-[var(--muted)]">مجموع الطلب الرئيسي</p><b>{formatPrice(Number(parent.total_amount))}</b></div></header><div className="grid gap-3 p-4">{(parent.child_orders ?? []).map((child) => { const store = Array.isArray(child.vendor) ? child.vendor[0] : child.vendor; const choices = getOrderStatusChoices(child.status); const childContact = customerContactByOrderId.get(child.id); return <section key={child.id} className="rounded-xl border border-[var(--line)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{store?.business_name || "متجر"} · <Link href={`/admin/orders/${child.id}`} className="text-[var(--brand-orange)]">{child.order_number}</Link></p><p className="mt-1 text-xs text-[var(--muted)]">{statusLabel(child.status)} · {paymentMethodLabel(child.payment_method)} · {statusLabel(child.payment_status)}</p></div><b>{formatPrice(Number(child.total_amount))}</b></div>{child.items?.length ? <ul className="mt-3 grid gap-1 border-t border-[var(--line)] pt-3 text-sm">{child.items.map((item) => <li key={item.id} className="flex justify-between gap-3"><span>{typeof item.product_name === "string" ? item.product_name : (item.product_name as Record<string, string>)?.ar || (item.product_name as Record<string, string>)?.en || "منتج"} × {item.quantity}</span><span>{formatPrice(Number(item.total_amount))}</span></li>)}</ul> : null}<div className="mt-3 flex flex-wrap gap-2"><InvoicePreviewButton orderId={child.id} orderNumber={child.order_number} amount={Number(child.total_amount)} subtotal={Number(child.subtotal)} taxAmount={Number(child.tax_amount)} deliveryFee={Number(child.delivery_fee)} discountAmount={Number(child.discount_amount)} couponCode={child.coupon_code} createdAt={child.created_at} items={child.items ?? []} paymentMethod={child.payment_method} paymentStatus={child.payment_status} orderStatus={child.status} serviceFee={Number(child.service_fee)} tipAmount={Number(child.tip_amount)} notes={child.notes} storeName={store?.business_name} storePhone={store?.phone} storeAddress={store?.store_address} customerName={childContact?.customer_name || customerName} customerEmail={childContact?.customer_email || customerEmail} customerPhone={childContact?.customer_phone || customerPhone} />{receiptUrls.get(child.id) ? <a target="_blank" rel="noreferrer" href={receiptUrls.get(child.id)!} className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold text-[var(--brand-orange)]">فتح الإيصال</a> : null}{profile.role === "super_admin" ? <DeleteAdminOrderButton orderId={child.id} orderNumber={child.order_number} /> : null}</div>{choices.length ? <form action={setAdminOrderStatus} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="order_id" value={child.id}/><input type="hidden" name="return_to" value={href(page)}/><select name="status" defaultValue="" required aria-label={`اختر مرحلة الطلب لتحديث طلب ${statusLabel(child.status)}`} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm"><option value="" disabled>اختر مرحلة الطلب</option>{ORDER_STATUS_OPTIONS.map((status) => <option key={status} value={status} disabled={!choices.some((choice) => choice === status)}>{statusLabel(status)}{status === child.status ? " · الحالة الحالية" : ""}</option>)}</select><OrderStatusSubmitButton label="تحديث الحالة" className="rounded-lg bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white"/></form> : null}</section>; })}</div></article>; })}</div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm">لا توجد طلبات تطابق البحث.</p>}
    {data?.length ? <div className="mt-5 flex items-center justify-between text-sm"><span>{page} / {pages}</span><div className="flex gap-2">{page > 1 ? <Link className="rounded-lg border px-3 py-2" href={href(page - 1)}>السابق</Link> : null}{page < pages ? <Link className="rounded-lg border px-3 py-2" href={href(page + 1)}>التالي</Link> : null}</div></div> : null}
  </>;
}





