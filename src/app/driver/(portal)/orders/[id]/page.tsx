import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDeliveryMap } from "@/components/maps/delivery-tracking-map";
import { requireDriver } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";
import { DriverOrderStatusForm } from "@/components/drivers/driver-order-status-form";

export const dynamic = "force-dynamic";

export default async function DriverOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, user } = await requireDriver();
  const { id } = await params;
  const { data: order, error } = await db.from("orders")
    .select("id,order_number,status,created_at,vendor:vendors(business_name,phone,store_address)")
    .eq("id", id)
    .eq("driver_id", user.id)
    .maybeSingle();
  if (error || !order) notFound();
  const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
  return <section className="mx-auto max-w-5xl px-4 py-8">
    <Link href="/driver" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى توصيلاتي</Link>
    <header className="mt-4"><h1 className="text-2xl font-black">طلب {order.order_number}</h1><p className="mt-1 text-sm text-[var(--muted)]">{statusLabel(order.status)} · {vendor?.business_name || "المتجر"}</p></header>
    {vendor?.phone ? <a className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold" href={`tel:${vendor.phone}`} dir="ltr">{vendor.phone}</a> : null}
    {vendor?.store_address ? <p className="mt-2 text-sm text-[var(--muted)]">عنوان الاستلام: {vendor.store_address}</p> : null}
    <DriverOrderStatusForm orderId={order.id} status={order.status}/>
    {order.status !== "delivered" && order.status !== "cancelled" ? <div className="mt-5 rounded-2xl border border-[var(--line)] p-3 sm:p-4"><OrderDeliveryMap orderId={order.id} allowDriverLocation shareLocation={order.status === "out_for_delivery"} /></div> : <p className="mt-5 rounded-xl bg-[var(--surface)] p-4 text-sm">انتهى التوصيل؛ تم إيقاف مشاركة الموقع لهذا الطلب.</p>}
    {order.status !== "out_for_delivery" ? <p className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]">يبدأ إرسال موقعك إلى العميل عند تغيير حالة الطلب إلى «خرج للتوصيل».</p> : null}
  </section>;
}

