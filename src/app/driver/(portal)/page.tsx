import Link from "next/link";
import { Bell, MapPinned, PackageCheck, WalletCards } from "lucide-react";
import { requireDriver } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";
import { formatPrice } from "@/lib/marketplace";
import { DriverDashboardMap, DriverDashboardRealtimeRefresh } from "@/components/drivers/driver-dashboard-map";

export const dynamic = "force-dynamic";

type AssignedOrder = {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  vendor: { business_name: string } | { business_name: string }[] | null;
};
type PlatformOffer = { offer_id: string; order_id: string; order_number: string; store_name: string; expires_at: string };

export default async function DriverHomePage() {
  const { db, user, profile } = await requireDriver();
  const [
    { data: orders, count: activeCount, error: ordersError },
    { data: offerRows, error: offersError },
    { data: earnings, error: earningsError },
    { count: deliveredCount, error: deliveredError },
    { count: unreadCount, error: notificationsError },
    { data: driver, error: driverError },
  ] = await Promise.all([
    db.from("orders").select("id,order_number,status,created_at,vendor:vendors(business_name)", { count: "exact" })
      .eq("driver_id", user.id).in("status", ["accepted", "preparing", "ready", "out_for_delivery"])
      .order("created_at", { ascending: false }).limit(50),
    db.rpc("get_my_platform_driver_offers"),
    db.from("driver_earnings").select("amount,status").eq("driver_id", user.id).order("created_at", { ascending: false }).limit(50),
    db.from("orders").select("id", { count: "exact", head: true }).eq("driver_id", user.id).eq("status", "delivered"),
    db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_read", false).eq("is_archived", false),
    db.from("driver_profiles").select("last_latitude,last_longitude,last_seen_at").eq("user_id", user.id).maybeSingle(),
  ]);
  if (ordersError || offersError || earningsError || deliveredError || notificationsError || driverError) {
    throw ordersError || offersError || earningsError || deliveredError || notificationsError || driverError;
  }
  const ordersToDeliver = (orders ?? []) as AssignedOrder[];
  const offers = (offerRows ?? []) as PlatformOffer[];
  const mapOrder = ordersToDeliver.find((order) => order.status === "out_for_delivery")
    || ordersToDeliver.find((order) => order.status === "ready");
  const recentUnpaidEarnings = (earnings ?? []).filter((entry) => entry.status !== "paid").reduce((sum, entry) => sum + Number(entry.amount), 0);
  const driverPoint = driver?.last_latitude !== null && driver?.last_longitude !== null && driver?.last_latitude !== undefined && driver?.last_longitude !== undefined
    ? { latitude: Number(driver.last_latitude), longitude: Number(driver.last_longitude) }
    : null;

  return <section className="mx-auto max-w-5xl pb-5">
    <DriverDashboardRealtimeRefresh driverId={user.id}/>
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold text-[#749a37]">مساحة عملك</p><h1 className="mt-1 text-2xl font-black text-pretty">لوحة السائق</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">تابع عروض المنصة وتوصيلاتك النشطة من مكان واحد. تبقى حالة العمل مفعّلة أثناء انتقالك بين صفحات البوابة.</p></div>
      <Link href="/driver/profile" className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-4 py-2 text-sm font-bold hover:border-[var(--brand-orange)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]">ملفي الشخصي</Link>
    </header>

    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Stat href="/driver/offers" label="عروض تنتظر ردك" value={String(offers.length)} detail="توزيع المنصة" icon={<MapPinned aria-hidden="true"/>} accent={offers.length > 0}/>
      <Stat href="/driver/orders" label="طلبات نشطة" value={String(activeCount ?? ordersToDeliver.length)} detail="مسندة إلى حسابك" icon={<PackageCheck aria-hidden="true"/>}/>
      <Stat href="/driver/earnings" label="مستحقات غير مدفوعة" value={formatPrice(recentUnpaidEarnings)} detail="ضمن أحدث 50 سجلًا" icon={<WalletCards aria-hidden="true"/>}/>
      <Stat href="/driver/notifications" label="إشعارات جديدة" value={String(unreadCount ?? 0)} detail={`${deliveredCount ?? 0} طلبًا مكتملًا إجمالًا`} icon={<Bell aria-hidden="true"/>}/>
    </div>

    <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,.7fr)]">
      <section className="min-w-0 rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold">خريطة التوصيل</h2><p className="mt-1 text-sm text-[var(--muted)]">تُحمّل الخريطة عند فتحها فقط. تظهر تفاصيل التسليم للطلب المسند إليك.</p></div><Link href="/driver/map" className="min-h-10 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold hover:border-[var(--brand-orange)]">فتح الخريطة</Link></div>
        <DriverDashboardMap driverId={user.id} orderId={mapOrder?.id ?? null} orderNumber={mapOrder?.order_number ?? null} initialLocation={driverPoint} lastSeenAt={driver?.last_seen_at ?? null}/>
      </section>
      <section className="min-w-0 rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">عروض التوصيل</h2><p className="mt-1 text-sm text-[var(--muted)]">طلبات منصة مناسبة لمناطق عملك.</p></div><Link href="/driver/offers" className="min-h-10 rounded-xl bg-[var(--brand-orange)] px-3 py-2 text-sm font-bold text-white">كل العروض</Link></div>
        {offers.length ? <ul className="mt-4 grid gap-2">{offers.slice(0, 3).map((offer) => <li key={offer.offer_id} className="rounded-xl bg-[var(--surface)] p-3"><Link href="/driver/offers" className="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]"><p className="font-bold">طلب {offer.order_number}</p><p className="mt-1 text-xs text-[var(--muted)]">الاستلام من {offer.store_name}</p><p className="mt-1 text-xs font-bold text-orange-800">قبول أو رفض قبل {new Date(offer.expires_at).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}</p></Link></li>)}</ul>
          : <p className="mt-4 rounded-xl bg-[var(--surface)] p-4 text-sm leading-6 text-[var(--muted)]">لا توجد عروض الآن. عند توفر طلب مناسب سيصل إشعار ويظهر مؤقت القبول هنا.</p>}
      </section>
    </div>

    <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold">طلباتك المسندة</h2><p className="mt-1 text-sm text-[var(--muted)]">الطلبات التي قبلتها أو أُسندت إليك من الإدارة.</p></div><Link href="/driver/orders" className="min-h-10 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold hover:border-[var(--brand-orange)]">عرض الكل</Link></div>
      {ordersToDeliver.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-2">{ordersToDeliver.slice(0, 6).map((order) => {
        const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
        return <li key={order.id}><Link href={`/driver/orders/${order.id}`} className="block min-h-28 rounded-xl border border-[var(--line)] p-4 transition-colors hover:border-[var(--brand-orange)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]"><div className="flex items-start justify-between gap-3"><h3 className="font-extrabold">طلب {order.order_number}</h3><span className="rounded-full bg-[var(--surface)] px-2 py-1 text-xs font-bold">{statusLabel(order.status)}</span></div><p className="mt-2 text-sm">{vendor?.business_name || "المتجر"}</p><time className="mt-2 block text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")}</time></Link></li>;
      })}</ul> : <p className="mt-4 rounded-xl bg-[var(--surface)] p-4 text-sm leading-6 text-[var(--muted)]">لا توجد طلبات مسندة حاليًا. ابدأ العمل حتى تظهر لك عروض المنصة المناسبة.</p>}
    </section>
    <p className="mt-4 text-xs leading-5 text-[var(--muted)]">أهلًا {profile.full_name || "بك"} — الموقع لا يُعرض على أنه مباشر إذا انقطع الاتصال أو تجاوز عمره الحد المسموح.</p>
  </section>;
}

function Stat({ href, label, value, detail, icon, accent = false }: { href: string; label: string; value: string; detail: string; icon: React.ReactNode; accent?: boolean }) {
  return <Link href={href} className={`min-w-0 rounded-2xl border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)] ${accent ? "border-orange-200 bg-orange-50" : "border-[var(--line)] bg-white hover:border-[var(--brand-orange)]"}`}>
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-bold text-[var(--muted)]">{label}</p><p className="mt-2 break-words text-xl font-black tabular-nums">{value}</p><p className="mt-1 text-xs text-[var(--muted)]">{detail}</p></div><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-[var(--brand-orange)]">{icon}</span></div>
  </Link>;
}
