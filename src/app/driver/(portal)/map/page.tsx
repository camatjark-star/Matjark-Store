import Link from "next/link";
import { DriverDashboardMap } from "@/components/drivers/driver-dashboard-map";
import { requireDriver } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DriverMapPage() {
  const { db, user } = await requireDriver("/driver/map");
  const [{ data: orders, error: ordersError }, { data: driver, error: driverError }] = await Promise.all([
    db.from("orders").select("id,order_number,status").eq("driver_id", user.id)
      .in("status", ["accepted", "preparing", "ready", "out_for_delivery"])
      .order("driver_assigned_at", { ascending: false }).limit(10),
    db.from("driver_profiles").select("last_latitude,last_longitude,last_seen_at").eq("user_id", user.id).maybeSingle(),
  ]);
  if (ordersError || driverError || !driver) throw ordersError || driverError || new Error("Driver map data is unavailable");
  const activeOrder = (orders ?? []).find((order) => order.status === "out_for_delivery")
    || (orders ?? []).find((order) => order.status === "ready");
  const ownLocation = driver.last_latitude !== null && driver.last_longitude !== null
    ? { latitude: Number(driver.last_latitude), longitude: Number(driver.last_longitude) }
    : null;

  return <section className="mx-auto max-w-5xl pb-5">
    <Link href="/driver" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى الرئيسية</Link>
    <header className="mt-3"><p className="text-xs font-bold text-[#749a37]">الموقع والمسار</p><h1 className="mt-1 text-2xl font-black">خريطة التوصيل</h1><p className="mt-2 text-sm leading-6 text-[var(--muted)]">الخريطة لا تُحمّل قبل طلبها. تعرض موقعك الحالي عند حداثته، وتعرض مسار الطلب المسند إليك فقط.</p></header>
    {activeOrder ? <div className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5"><h2 className="font-extrabold">طلب {activeOrder.order_number}</h2><DriverDashboardMap driverId={user.id} orderId={activeOrder.id} orderNumber={activeOrder.order_number} initialLocation={ownLocation} lastSeenAt={driver.last_seen_at} defaultOpen/></div>
      : <div className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5"><h2 className="font-extrabold">موقع السائق ومناطق الطلب</h2><p className="mt-1 text-sm text-[var(--muted)]">لا يوجد طلب مسند إليك الآن. توضح المناطق البرتقالية نطاقات وجود طلبات منصة تنتظر الاستلام أو التوزيع.</p><DriverDashboardMap driverId={user.id} orderId={null} orderNumber={null} initialLocation={ownLocation} lastSeenAt={driver.last_seen_at} defaultOpen/></div>}
    {(orders ?? []).some((order) => order.status === "accepted" || order.status === "preparing") ? <p className="mt-4 rounded-xl bg-[var(--surface)] p-4 text-sm leading-6 text-[var(--muted)]">هناك طلب قيد تجهيز المتجر. ستظهر خريطة الاستلام بعد أن يصبح الطلب جاهزًا.</p> : null}
  </section>;
}
