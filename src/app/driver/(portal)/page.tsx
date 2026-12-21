import Link from "next/link";
import { requireDriver } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";
import { DriverPresenceControl } from "@/components/drivers/driver-presence-control";

export const dynamic = "force-dynamic";

export default async function DriverHomePage() {
  const { db, user } = await requireDriver();
  const [{ data: orders, error }, { data: driver }] = await Promise.all([
    db.from("orders").select("id,order_number,status,created_at,vendor:vendors(business_name)")
      .eq("driver_id", user.id).in("status", ["ready", "out_for_delivery"]).order("created_at", { ascending: false }),
    db.from("driver_profiles").select("availability_status").eq("user_id", user.id).maybeSingle(),
  ]);
  if (error) throw error;
  return <section className="mx-auto max-w-5xl px-4 py-8">
    <p className="text-xs font-bold text-[#749a37]">منطقة السائق</p>
    <h1 className="mt-1 text-2xl font-black">توصيلاتي</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">افتح الطلب لعرض المتجر وعنوان التسليم ومشاركة موقعك أثناء التوصيل.</p>
    <div className="mt-5"><DriverPresenceControl initialAvailable={driver?.availability_status === "available"} /></div>
    <div className="mt-4 flex flex-wrap gap-2"><Link href="/driver/orders" className="min-h-10 rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold">كل الطلبات</Link><Link href="/driver/profile" className="min-h-10 rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold">ملفي</Link><Link href="/driver/earnings" className="min-h-10 rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold">مستحقاتي</Link></div>
    {orders?.length ? <ul className="mt-5 grid gap-3 sm:grid-cols-2">{orders.map((order) => {
      const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
      return <li key={order.id}><Link href={`/driver/orders/${order.id}`} className="block min-h-28 rounded-2xl border border-[var(--line)] p-4 transition hover:border-[var(--brand-orange)]"><div className="flex items-start justify-between gap-3"><h2 className="font-extrabold">طلب {order.order_number}</h2><span className="rounded-full bg-[var(--surface)] px-2 py-1 text-xs font-bold">{statusLabel(order.status)}</span></div><p className="mt-2 text-sm">{vendor?.business_name || "المتجر"}</p><p className="mt-2 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")}</p></Link></li>;
    })}</ul> : <p className="mt-5 rounded-2xl border border-[var(--line)] p-5 text-sm text-[var(--muted)]">لا توجد طلبات مسندة للتوصيل حاليًا.</p>}
  </section>;
}

