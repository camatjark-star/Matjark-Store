import Link from "next/link";
import { requireDriver } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";

export default async function DriverOrdersPage() {
  const { db, user } = await requireDriver("/driver/orders");
  const { data, error } = await db.from("orders").select("id,order_number,status,created_at,delivered_at,vendor:vendors(business_name)")
    .eq("driver_id", user.id).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return <section><h1 className="text-2xl font-black">طلبات التوصيل</h1><p className="mt-1 text-sm text-[var(--muted)]">الطلبات المسندة إلى حسابك فقط.</p>
    {data?.length ? <ul className="mt-5 grid gap-3 sm:grid-cols-2">{data.map((order) => { const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor; return <li key={order.id}><Link href={`/driver/orders/${order.id}`} className="block min-h-28 rounded-2xl border border-[var(--line)] bg-white p-4 hover:border-[var(--brand-orange)]"><div className="flex justify-between gap-3"><b>طلب {order.order_number}</b><span className="text-xs font-bold">{statusLabel(order.status)}</span></div><p className="mt-2 text-sm">{vendor?.business_name || "المتجر"}</p><time className="mt-2 block text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")}</time></Link></li>; })}</ul> : <p className="mt-5 rounded-xl bg-white p-5 text-sm text-[var(--muted)]">لا توجد طلبات مسندة إليك.</p>}
  </section>;
}
