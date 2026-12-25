import Link from "next/link";
import { notFound } from "next/navigation";
import { assignDriverToOrder, setAdminOrderStatus } from "@/app/actions";
import { InvoicePreviewButton } from "@/components/account/invoice-preview-button";
import { DeleteAdminOrderButton } from "@/components/admin/delete-admin-order-button";
import { OrderStatusSubmitButton } from "@/components/orders/order-status-submit-button";
import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";
import { getOrderStatusChoices, ORDER_STATUS_OPTIONS } from "@/lib/order-workflow";

export const dynamic = "force-dynamic";
export default async function AdminOrderDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ updated?: string; error?: string; driver_required?: string; driver_updated?: string; driver_error?: string }> }) {
  const { db, profile } = await requireAdminPermission("orders.manage");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { data: order, error } = await db.from("orders").select("id,order_number,status,driver_id,delivery_proof_path,payment_method,payment_status,subtotal,discount_amount,tax_amount,delivery_fee,service_fee,tip_amount,total_amount,coupon_code,created_at,notes,customer:profiles(full_name,email,phone),vendor:vendors(business_name,phone,store_address,logo_url),items:order_items(id,product_name,variant_name,quantity,unit_price,tax_amount,discount_amount,total_amount),payments(id,receipt_path)").eq("id", id).maybeSingle();
  if (error || !order) notFound();
  const { data: customerContacts, error: contactError } = await db.rpc("get_admin_order_customer_contacts", { p_order_ids: [order.id] });
  if (contactError) throw contactError;
  const customerContact = customerContacts?.[0];
  const customer = Array.isArray(order.customer) ? order.customer[0] : order.customer;
  const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
  const payment = Array.isArray(order.payments) ? order.payments[0] : order.payments;
  const canViewReceipts = profile.role === "super_admin" || (await db.rpc("has_staff_permission", { p_permission: "payments.manage" })).data === true;
  const { data: receipt } = canViewReceipts && payment?.receipt_path ? await db.storage.from("payment-receipts").createSignedUrl(payment.receipt_path, 300) : { data: null };
  const { data: history } = await db.from("order_status_history").select("old_status,new_status,created_at").eq("order_id", order.id).order("created_at", { ascending: true });
  const customerName = customerContact?.customer_name || customer?.full_name || undefined;
  const customerEmail = customerContact?.customer_email || customer?.email || undefined;
  const customerPhone = customerContact?.customer_phone || customer?.phone || undefined;
  const items = order.items ?? [];
  const choices = getOrderStatusChoices(order.status);
  const { data: canManageDrivers, error: driverPermissionError } = await db.rpc("has_staff_permission", { p_permission: "drivers.manage" });
  if (driverPermissionError) throw driverPermissionError;
  const { data: drivers, error: driversError } = canManageDrivers === true && order.status === "ready"
    ? await db.rpc("get_driver_available_for_admin")
    : { data: [], error: null };
  if (driversError) throw driversError;
  const { data: assignedDriver, error: assignedDriverError } = canManageDrivers === true && order.driver_id
    ? await db.from("profiles").select("id,full_name").eq("id", order.driver_id).maybeSingle()
    : { data: null, error: null };
  if (assignedDriverError) throw assignedDriverError;
  const [{ data: deliveryProof }, { data: deliveryStages, error: deliveryStagesError }] = await Promise.all([
    canManageDrivers === true && order.delivery_proof_path ? db.storage.from("driver-delivery-proofs").createSignedUrl(order.delivery_proof_path, 60) : Promise.resolve({ data: null, error: null }),
    canManageDrivers === true && order.driver_id ? db.from("driver_delivery_stage_events").select("stage,occurred_at").eq("order_id", order.id).order("occurred_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (deliveryStagesError) throw deliveryStagesError;

  return <>
    {query.updated ? <p role="status" className="mb-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث حالة الطلب وإشعار العميل.</p> : null}
    {query.driver_required ? <p role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">عيّن سائقًا نشطًا لهذا الطلب قبل تحويله إلى قيد التوصيل.</p> : null}
    {query.error ? <p role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث الحالة. تحقق من تسلسل الحالة المسموح ثم حاول مجددًا.</p> : null}
    {query.driver_updated ? <p role="status" className="mb-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث السائق المعيّن للطلب.</p> : null}
    {query.driver_error ? <p role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تعيين السائق. تأكد من حالة الطلب وأن حساب السائق نشط.</p> : null}
    <Link href="/admin/orders" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى الطلبات</Link>
    <div className="mt-4 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-black">طلب {order.order_number}</h1><p className="mt-1 text-sm text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {statusLabel(order.status)}</p></div><div className="flex items-center gap-3"><strong className="text-xl">{formatPrice(Number(order.total_amount))}</strong>{profile.role === "super_admin" ? <DeleteAdminOrderButton orderId={order.id} orderNumber={order.order_number} /> : null}</div></div>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">العميل والمتجر</h2><p className="mt-3 text-sm">{customerName || "عميل"}</p>{customerPhone ? <p className="mt-1 text-sm">رقم الهاتف: <a href={`tel:${customerPhone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{customerPhone}</a></p> : <p className="mt-1 text-sm text-[var(--muted)]">لا يوجد رقم هاتف مسجل.</p>}{customerEmail ? <p className="mt-1 break-all text-sm">{customerEmail}</p> : null}<p className="mt-3 border-t pt-3 text-sm">{vendor?.business_name || "متجر"}{vendor?.phone ? ` · ${vendor.phone}` : ""}</p>{order.notes ? <p className="mt-3 text-sm">ملاحظة: {order.notes}</p> : null}</section>
      <section className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">الدفع والإجمالي</h2><dl className="mt-3 grid gap-2 text-sm"><Pair label="طريقة الدفع" value={paymentMethodLabel(order.payment_method)}/><Pair label="حالة الدفع" value={statusLabel(order.payment_status)}/><Pair label="المنتجات" value={formatPrice(Number(order.subtotal))}/><Pair label="الخصم" value={formatPrice(Number(order.discount_amount))}/><Pair label="التوصيل والضريبة" value={formatPrice(Number(order.delivery_fee) + Number(order.tax_amount))}/><Pair label="رسوم الخدمة والإكرامية" value={formatPrice(Number(order.service_fee) + Number(order.tip_amount))}/><Pair label="الإجمالي" value={formatPrice(Number(order.total_amount))}/></dl>{receipt?.signedUrl ? <a href={receipt.signedUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-bold text-[var(--brand-orange)]">فتح إيصال الدفع</a> : null}</section>
    </div>
    {canManageDrivers === true && order.status === "ready" ? <section className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">تعيين سائق التوصيل</h2><p className="mt-1 text-sm text-[var(--muted)]">يعرض النظام السائقين المتاحين فقط، ويتحقق من المنطقة عند الحفظ.</p><form action={assignDriverToOrder} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="order_id" value={order.id}/><select name="driver_id" defaultValue={order.driver_id || ""} aria-label="سائق التوصيل" className="min-h-11 min-w-56 rounded-xl border border-[var(--line)] px-3 py-2 text-sm"><option value="">بدون سائق معيّن</option>{assignedDriver && !(drivers ?? []).some((driver: {driver_id: string}) => driver.driver_id === assignedDriver.id) ? <option value={assignedDriver.id}>{assignedDriver.full_name || assignedDriver.id} · السائق الحالي</option> : null}{((drivers ?? []) as Array<{driver_id: string; full_name: string | null; vehicle_model: string}>).map((driver) => <option key={driver.driver_id} value={driver.driver_id}>{driver.full_name || driver.driver_id} · {driver.vehicle_model}</option>)}</select><button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">حفظ السائق</button></form></section> : order.status === "out_for_delivery" ? <p className="mt-5 rounded-xl bg-[var(--surface)] p-3 text-sm">بدأ التوصيل؛ لا يمكن تغيير إسناد السائق لهذه المرحلة.</p> : null}
    {canManageDrivers === true && (deliveryStages?.length || deliveryProof?.signedUrl) ? <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">سجل التوصيل</h2>{deliveryStages?.length ? <ol className="mt-3 grid gap-2 text-sm">{deliveryStages.map((event) => <li key={`${event.stage}-${event.occurred_at}`} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--surface)] p-3"><b>{adminDeliveryStageLabel(event.stage)}</b><time className="text-xs text-[var(--muted)]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(event.occurred_at))}</time></li>)}</ol> : null}{deliveryProof?.signedUrl ? <a href={deliveryProof.signedUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold">فتح إثبات التسليم</a> : null}</section> : null}
    <section className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">المنتجات</h2>{items.length ? <ul className="mt-3 grid gap-2">{items.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm"><span>{typeof item.product_name === "string" ? item.product_name : item.product_name.ar || item.product_name.en || "منتج"}{item.variant_name ? ` · ${item.variant_name}` : ""} × {item.quantity}</span><b>{formatPrice(Number(item.total_amount))}</b></li>)}</ul> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد تفاصيل منتجات محفوظة.</p>}
      {choices.length ? <form action={setAdminOrderStatus} className="mt-4 flex flex-wrap gap-2"><input type="hidden" name="order_id" value={order.id}/><input type="hidden" name="return_to" value={`/admin/orders/${order.id}`}/><select name="status" defaultValue="" required aria-label={`اختر مرحلة الطلب لتحديث طلب ${statusLabel(order.status)}`} className="min-h-11 rounded-xl border px-3 py-2 text-sm"><option value="" disabled>اختر مرحلة الطلب</option>{ORDER_STATUS_OPTIONS.map((value) => <option key={value} value={value} disabled={!choices.some((choice) => choice === value)}>{statusLabel(value)}{value === order.status ? " · الحالة الحالية" : ""}</option>)}</select><OrderStatusSubmitButton label="تحديث حالة الطلب" className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white"/></form> : null}
      <div className="mt-4"><InvoicePreviewButton orderId={order.id} orderNumber={order.order_number} amount={Number(order.total_amount)} subtotal={Number(order.subtotal)} taxAmount={Number(order.tax_amount)} deliveryFee={Number(order.delivery_fee)} discountAmount={Number(order.discount_amount)} couponCode={order.coupon_code} createdAt={order.created_at} items={items} paymentMethod={order.payment_method} paymentStatus={order.payment_status} orderStatus={order.status} serviceFee={Number(order.service_fee)} tipAmount={Number(order.tip_amount)} notes={order.notes} customerName={customerName} customerEmail={customerEmail} customerPhone={customerPhone} storeName={vendor?.business_name} storePhone={vendor?.phone} storeAddress={vendor?.store_address} storeLogo={vendor?.logo_url}/></div>
    </section>
    {history?.length ? <section className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">سجل الحالة</h2><ol className="mt-3 grid gap-2">{history.map((event, index) => <li key={`${event.created_at}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm"><span>{event.old_status ? `${statusLabel(event.old_status)} ← ` : ""}{statusLabel(event.new_status)}</span><time className="text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</time></li>)}</ol></section> : null}
  </>;
}

function Pair({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">{label}</dt><dd className="font-bold">{value}</dd></div>;
}

function adminDeliveryStageLabel(stage: string) {
  if (stage === "arrived_store") return "وصل إلى المتجر";
  if (stage === "picked_up") return "استلم الطلب";
  if (stage === "arrived_customer") return "وصل إلى العميل";
  if (stage === "delivered") return "تم التسليم";
  return "تحديث توصيل";
}
