import Link from "next/link";
import { requireDriver } from "@/lib/auth";
import { DriverPresenceControl } from "@/components/drivers/driver-presence-control";
import { DriverMobileNavigation } from "@/components/drivers/driver-portal-navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: { template: "%s | بوابة السائق", default: "بوابة السائق" }, robots: { index: false, follow: false } };

export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const { db, user, profile } = await requireDriver();
  const [{ data: driver, error: driverError }, { count: activeOrderCount, error: ordersError }, { count: activeDeliveryCount, error: deliveryError }] = await Promise.all([
    db.from("driver_profiles").select("availability_status,last_seen_at").eq("user_id", user.id).maybeSingle(),
    db.from("orders").select("id", { count: "exact", head: true }).eq("driver_id", user.id).in("status", ["accepted", "preparing", "ready", "out_for_delivery"]),
    db.from("orders").select("id", { count: "exact", head: true }).eq("driver_id", user.id).eq("status", "out_for_delivery"),
  ]);
  if (driverError || ordersError || deliveryError || !driver) throw driverError || ordersError || deliveryError || new Error("Driver status is unavailable");
  const links = [["الرئيسية", "/driver"], ["عروض التوصيل", "/driver/offers"], ["طلباتي", "/driver/orders"], ["الخريطة", "/driver/map"], ["السجل", "/driver/history"], ["المستحقات", "/driver/earnings"], ["التقييمات", "/driver/ratings"], ["الإشعارات", "/driver/notifications"], ["ملفي", "/driver/profile"]];
  return <div className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-5 sm:pt-7 lg:pb-8" dir="rtl">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#eef5df] p-4 sm:p-5">
      <div><p className="text-xs font-bold text-[#64852e]">بوابة السائق</p><p className="mt-1 text-lg font-black">مرحبًا {profile.full_name || "بك"}</p></div>
      <nav className="hidden flex-wrap gap-1 sm:flex" aria-label="تنقل السائق">{links.map(([label, href]) => <Link key={href} href={href} prefetch={false} className="min-h-10 rounded-xl px-3 py-2 text-sm font-bold text-[var(--muted)] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]">{label}</Link>)}</nav>
    </header>
    <div className="mb-4"><DriverPresenceControl driverId={user.id} initialAvailable={driver.availability_status === "available"} initialLocationUpdatedAt={driver.last_seen_at} activeOrderCount={activeOrderCount || 0} activeDeliveryCount={activeDeliveryCount || 0} /></div>
    <main className="min-w-0">{children}</main>
    <DriverMobileNavigation/>
  </div>;
}
