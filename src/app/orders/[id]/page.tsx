import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoicePreviewButton } from "@/components/account/invoice-preview-button";
import { CustomerDeliveryTracking } from "@/components/maps/delivery-tracking-map";
import { requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";
import { DriverRatingForm } from "@/components/orders/driver-rating-form";
import { DriverPublicPhoto } from "@/components/orders/driver-public-photo";
import { CustomerDeliveryProgressRealtime } from "@/components/orders/customer-delivery-progress-realtime";

export const dynamic = "force-dynamic";

export default async function CustomerOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, user } = await requireUser();
  const { id } = await params;
  const { data: order, error } = await db.from("orders").select("id,order_number,status,fulfillment_type,driver_id,delivery_driver_type,store_driver_id,driver_arrived_store_at,driver_pickup_confirmed_at,driver_arrived_customer_at,driver_delivery_completed_at,delivery_proof_path,payment_method,payment_status,subtotal,discount_amount,tax_amount,delivery_fee,service_fee,tip_amount,total_amount,coupon_code,created_at,notes,customer:profiles!orders_customer_id_fkey(full_name,email,phone),vendor:vendors(business_name,phone,store_address),items:order_items(id,product_name,variant_name,quantity,unit_price,tax_amount,discount_amount,total_amount)").eq("id", id).eq("customer_id", user.id).maybeSingle();
  if (error || !order) notFound();
  const customer = Array.isArray(order.customer) ? order.customer[0] : order.customer;
  const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
  const [{ data: history }, { data: deliveryStages, error: stagesError }, driverResult, storeDriverResult, ratingResult, globalTrackingResult] = await Promise.all([
    db.from("order_status_history").select("old_status,new_status,created_at").eq("order_id", order.id).order("created_at", { ascending: true }),
    order.delivery_driver_type === "platform" && order.driver_id ? db.from("driver_delivery_stage_events").select("stage,occurred_at").eq("order_id", order.id).order("occurred_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
    order.status === "out_for_delivery" && order.delivery_driver_type === "platform" && order.driver_id ? db.rpc("get_order_driver_public_details", { p_order_id: order.id }) : Promise.resolve({ data: [], error: null }),
    order.status === "out_for_delivery" && order.delivery_driver_type === "store" && order.store_driver_id ? db.rpc("get_order_store_driver_public_details", { p_order_id: order.id }) : Promise.resolve({ data: [], error: null }),
    order.status === "delivered" && order.driver_id ? db.from("driver_ratings").select("id,rating").eq("order_id", order.id).eq("customer_id", user.id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    order.fulfillment_type === "global" ? db.rpc("get_my_global_order_tracking", { p_order_id: order.id }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (stagesError || driverResult.error || storeDriverResult.error || ratingResult.error || globalTrackingResult.error) throw stagesError || driverResult.error || storeDriverResult.error || ratingResult.error || globalTrackingResult.error;
  const proofResult = order.delivery_proof_path
    ? await db.storage.from("driver-delivery-proofs").createSignedUrl(order.delivery_proof_path, 60)
    : null;
  if (proofResult?.error) console.error("Could not create customer delivery-proof link", { code: proofResult.error.name });
  const driverDetails = Array.isArray(driverResult.data) ? driverResult.data[0] : null;
  const storeDriverDetails = Array.isArray(storeDriverResult.data) ? storeDriverResult.data[0] : null;
  const globalTrackings = Array.isArray(globalTrackingResult.data) ? globalTrackingResult.data as { status: string; tracking_number: string | null; tracking_url: string | null; expected_delivery_from: string | null; expected_delivery_to: string | null; events: { status: string; description: string; occurred_at: string }[] }[] : [];
  const items = order.items ?? [];

  return <section className="mx-auto max-w-4xl px-4 py-8">
    {order.delivery_driver_type === "platform" && order.driver_id ? <CustomerDeliveryProgressRealtime orderId={order.id}/> : null}
    <Link href="/orders" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى طلباتي</Link>
    <header className="mt-4 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-black">طلب {order.order_number}</h1><p className="mt-1 text-sm text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {statusLabel(order.status)}</p></div><strong className="text-xl">{formatPrice(Number(order.total_amount))}</strong></header>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <article className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">بيانات العميل</h2><p className="mt-3 text-sm">{customer?.full_name || "عميل"}</p>{customer?.phone ? <p className="mt-1 text-sm">رقم الهاتف: <a href={`tel:${customer.phone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{customer.phone}</a></p> : <p className="mt-1 text-sm text-[var(--muted)]">لم يُضف رقم هاتف إلى الملف الشخصي.</p>}{customer?.email ? <p className="mt-1 break-all text-sm">{customer.email}</p> : null}</article>
      <article className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">{order.fulfillment_type === "global" ? "نوع التنفيذ" : "المتجر"}</h2><p className="mt-3 text-sm">{order.fulfillment_type === "global" ? "منتجات عالمية · شحن دولي" : vendor?.business_name || "متجر"}</p>{order.fulfillment_type !== "global" && vendor?.phone ? <p className="mt-1 text-sm">{vendor.phone}</p> : null}{order.fulfillment_type !== "global" && vendor?.store_address ? <p className="mt-1 text-sm">{vendor.store_address}</p> : null}{order.notes ? <p className="mt-3 border-t pt-3 text-sm">ملاحظاتك: {order.notes}</p> : null}</article>
      <article className="rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">الدفع والإجمالي</h2><dl className="mt-3 grid gap-2 text-sm"><Pair label="طريقة الدفع" value={paymentMethodLabel(order.payment_method)}/><Pair label="حالة الدفع" value={statusLabel(order.payment_status)}/><Pair label="المنتجات" value={formatPrice(Number(order.subtotal))}/><Pair label="الخصم" value={formatPrice(Number(order.discount_amount))}/><Pair label="الضريبة والتوصيل" value={formatPrice(Number(order.tax_amount) + Number(order.delivery_fee))}/><Pair label="الإجمالي" value={formatPrice(Number(order.total_amount))}/></dl></article>
    </div>
    {order.fulfillment_type === "global" ? <article className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">متابعة الشحن الدولي</h2><p className="mt-1 text-xs leading-6 text-[var(--muted)]">الشحن الدولي مستقل عن سائق التوصيل المحلي. تعرض هذه الصفحة التتبع المصرح به لهذا الطلب فقط.</p>{globalTrackings.length ? <div className="mt-3 grid gap-3">{globalTrackings.map((tracking,index)=><section key={`${tracking.status}-${index}`} className="rounded-xl bg-[var(--surface)] p-3"><p className="font-bold">{tracking.status}</p><p className="mt-1 text-sm">الموعد المتوقع: {tracking.expected_delivery_from || "—"} إلى {tracking.expected_delivery_to || "—"}</p>{tracking.tracking_number ? <p className="mt-1 text-sm">رقم التتبع: <span dir="ltr" className="font-mono">{tracking.tracking_number}</span></p> : null}{tracking.tracking_url ? <a href={tracking.tracking_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-bold text-[var(--brand-orange)]">فتح تتبع الناقل</a> : null}{tracking.events?.length ? <ol className="mt-3 grid gap-2">{tracking.events.map((event,eventIndex)=><li key={`${event.occurred_at}-${eventIndex}`} className="flex flex-wrap justify-between gap-2 border-t border-[var(--line)] pt-2 text-xs"><span>{event.status}{event.description ? ` · ${event.description}` : ""}</span><time>{new Date(event.occurred_at).toLocaleString("ar-EG")}</time></li>)}</ol> : null}</section>)}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]">لم يعتمد مسؤول التوريد الشراء أو يضف تحديثًا للشحنة بعد.</p>}</article> : null}
    {driverDetails ? <article className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">سائق التوصيل</h2><div className="mt-3 flex flex-wrap items-center gap-3"><DriverPublicPhoto orderId={order.id} name={driverDetails.driver_name || "السائق المعيّن"}/><div><p className="font-bold">{driverDetails.driver_name || "السائق المعيّن"}</p><p className="mt-1 text-xs text-[var(--muted)]">{driverDetails.vehicle_type} {driverDetails.vehicle_model || ""}</p></div>{driverDetails.phone ? <a href={`tel:${driverDetails.phone}`} dir="ltr" className="mr-auto min-h-10 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold">اتصال بالسائق</a> : null}</div><p className="mt-2 text-xs text-[var(--muted)]">تظهر بيانات التواصل والصورة وموقع السائق أثناء التوصيل فقط.</p></article> : null}
    {storeDriverDetails ? <article className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">سائق المتجر</h2><div className="mt-3 flex flex-wrap items-center gap-3"><div className="grid size-11 place-items-center rounded-full bg-[var(--surface)] text-sm font-black" aria-hidden="true">{storeDriverDetails.driver_name?.slice(0, 1) || "س"}</div><div><p className="font-bold">{storeDriverDetails.driver_name || "السائق المعيّن"}</p><p className="mt-1 text-xs text-[var(--muted)]">{storeDriverDetails.vehicle_type} {storeDriverDetails.vehicle_model || ""}</p></div>{storeDriverDetails.phone ? <a href={`tel:${storeDriverDetails.phone}`} dir="ltr" className="mr-auto min-h-10 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold">اتصال بالسائق</a> : null}</div><p className="mt-2 text-xs text-[var(--muted)]">هذا السائق تابع للمتجر الذي ينفذ طلبك.</p></article> : null}
    {order.status === "out_for_delivery" && order.driver_id ? <CustomerDeliveryTracking orderId={order.id} /> : null}
    {deliveryStages?.length ? <article className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">مراحل التوصيل</h2><ol className="mt-3 grid gap-2">{deliveryStages.map((event) => <li key={`${event.stage}-${event.occurred_at}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm"><b>{deliveryStageLabel(event.stage)}</b><time className="text-xs text-[var(--muted)]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(event.occurred_at))}</time></li>)}</ol></article> : null}
    {proofResult?.data?.signedUrl ? <article className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">إثبات التسليم</h2><a href={proofResult.data.signedUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold">عرض صورة إثبات التسليم</a></article> : null}
    {order.status === "delivered" && order.driver_id ? <article className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><h2 className="font-extrabold">تقييم التوصيل</h2>{ratingResult.data ? <p className="mt-2 text-sm">تم تسجيل تقييمك: {ratingResult.data.rating} من 5.</p> : <DriverRatingForm orderId={order.id}/>}</article> : null}
    <article className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">المنتجات</h2>{items.length ? <ul className="mt-3 grid gap-2">{items.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm"><span>{typeof item.product_name === "string" ? item.product_name : item.product_name.ar || item.product_name.en || "منتج"}{item.variant_name ? ` · ${item.variant_name}` : ""} × {item.quantity}</span><b>{formatPrice(Number(item.total_amount))}</b></li>)}</ul> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد تفاصيل منتجات محفوظة لهذا الطلب.</p>}<div className="mt-4"><InvoicePreviewButton orderId={order.id} orderNumber={order.order_number} amount={Number(order.total_amount)} subtotal={Number(order.subtotal)} taxAmount={Number(order.tax_amount)} deliveryFee={Number(order.delivery_fee)} discountAmount={Number(order.discount_amount)} couponCode={order.coupon_code} createdAt={order.created_at} items={items} paymentMethod={order.payment_method} paymentStatus={order.payment_status} orderStatus={order.status} serviceFee={Number(order.service_fee)} tipAmount={Number(order.tip_amount)} notes={order.notes} customerName={customer?.full_name} customerEmail={customer?.email} customerPhone={customer?.phone} storeName={vendor?.business_name} storePhone={vendor?.phone} storeAddress={vendor?.store_address} allowDownload /></div></article>
    {history?.length ? <article className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="font-extrabold">تحديثات الطلب</h2><ol className="mt-3 grid gap-2">{history.map((event, index) => <li key={`${event.created_at}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm"><span>{event.old_status ? `${statusLabel(event.old_status)} ← ` : ""}{statusLabel(event.new_status)}</span><time className="text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</time></li>)}</ol></article> : null}
  </section>;
}

function Pair({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">{label}</dt><dd className="font-bold">{value}</dd></div>;
}

function deliveryStageLabel(stage: string) {
  switch (stage) {
    case "arrived_store": return "وصل السائق إلى المتجر";
    case "picked_up": return "استلم السائق الطلب";
    case "arrived_customer": return "وصل السائق إلى عنوان التسليم";
    case "delivered": return "تم تسليم الطلب";
    default: return "تحديث توصيل";
  }
}
