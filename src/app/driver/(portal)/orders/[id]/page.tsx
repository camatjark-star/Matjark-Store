import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDeliveryMap } from "@/components/maps/delivery-tracking-map";
import { requireDriver } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";
import { DriverOrderStatusForm } from "@/components/drivers/driver-order-status-form";
import { DriverDeliveryProofUpload } from "@/components/drivers/driver-delivery-proof-upload";

export const dynamic = "force-dynamic";

export default async function DriverOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, user } = await requireDriver();
  const { id } = await params;
  const { data: order, error } = await db.from("orders")
    .select("id,order_number,status,created_at,driver_arrived_store_at,driver_pickup_confirmed_at,driver_arrived_customer_at,driver_delivery_completed_at,delivery_proof_path,vendor:vendors(business_name,phone,store_address)")
    .eq("id", id)
    .eq("driver_id", user.id)
    .maybeSingle();
  if (error || !order) notFound();
  const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
  const proofResult = order.delivery_proof_path
    ? await db.storage.from("driver-delivery-proofs").createSignedUrl(order.delivery_proof_path, 60)
    : null;
  if (proofResult?.error) console.error("Could not create private delivery-proof link", { code: proofResult.error.name });
  return <section className="mx-auto max-w-5xl px-4 py-8">
    <Link href="/driver" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى توصيلاتي</Link>
    <header className="mt-4"><h1 className="text-2xl font-black">طلب {order.order_number}</h1><p className="mt-1 text-sm text-[var(--muted)]">{statusLabel(order.status)} · {vendor?.business_name || "المتجر"}</p></header>
    {vendor?.phone ? <a className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold" href={`tel:${vendor.phone}`} dir="ltr">{vendor.phone}</a> : null}
    {vendor?.store_address ? <p className="mt-2 text-sm text-[var(--muted)]">عنوان الاستلام: {vendor.store_address}</p> : null}
    <DriverOrderStatusForm orderId={order.id} status={order.status} arrivedStore={order.driver_arrived_store_at} arrivedCustomer={order.driver_arrived_customer_at}/>
    <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4" aria-labelledby="driver-delivery-progress">
      <h2 id="driver-delivery-progress" className="font-extrabold">مراحل التوصيل</h2>
      <ol className="mt-3 grid gap-2 text-sm">
        <Progress label="وصلت إلى المتجر" at={order.driver_arrived_store_at}/>
        <Progress label="استلمت الطلب" at={order.driver_pickup_confirmed_at}/>
        <Progress label="وصلت إلى العميل" at={order.driver_arrived_customer_at}/>
        <Progress label="تم التسليم" at={order.driver_delivery_completed_at}/>
      </ol>
    </section>
    {order.status === "out_for_delivery" ? <DriverDeliveryProofUpload orderId={order.id} driverId={user.id} saved={Boolean(order.delivery_proof_path)}/> : null}
    {proofResult?.data?.signedUrl ? <a href={proofResult.data.signedUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold">عرض إثبات التسليم</a> : null}
    {order.status !== "delivered" && order.status !== "cancelled" ? <div className="mt-5 rounded-2xl border border-[var(--line)] p-3 sm:p-4"><OrderDeliveryMap orderId={order.id} allowDriverLocation /></div> : <p className="mt-5 rounded-xl bg-[var(--surface)] p-4 text-sm">انتهى التوصيل؛ تم إيقاف مشاركة الموقع لهذا الطلب.</p>}
    {order.status === "out_for_delivery" ? <p className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]">يُرسل موقعك للعميل المصرح له أثناء التوصيل من خلال حالة GPS أعلى البوابة.</p> : null}
  </section>;
}

function Progress({ label, at }: { label: string; at: string | null }) {
  return <li className="flex items-start justify-between gap-3 rounded-xl bg-[var(--surface)] px-3 py-2">
    <span className="font-bold">{label}</span>
    {at ? <time className="shrink-0 text-xs text-emerald-800">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(at))}</time> : <span className="shrink-0 text-xs text-[var(--muted)]">لم تسجل بعد</span>}
  </li>;
}

