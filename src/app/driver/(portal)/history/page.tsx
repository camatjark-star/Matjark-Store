import Link from "next/link";
import { requireDriver } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";

export default async function DriverHistoryPage() {
  const { db, user } = await requireDriver("/driver/history");
  const { data, error } = await db.from("orders").select("id,order_number,status,created_at,delivered_at,vendor:vendors(business_name)")
    .eq("driver_id", user.id).in("status", ["delivered", "cancelled"]).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return <section><h1 className="text-2xl font-black">سجل التوصيل</h1>{data?.length ? <div className="mt-5 grid gap-3">{data.map((order) => { const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor; return <Link key={order.id} href={`/driver/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-white p-4"><div><b>طلب {order.order_number}</b><p className="mt-1 text-sm text-[var(--muted)]">{vendor?.business_name || "المتجر"} · {statusLabel(order.status)}</p></div></Link>; })}</div> : <p className="mt-4 rounded-xl bg-white p-5 text-sm text-[var(--muted)]">لا يوجد سجل توصيل بعد.</p>}</section>;
}
