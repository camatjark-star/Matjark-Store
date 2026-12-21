import Link from "next/link";
import { assignMerchantOrderDriver } from "@/app/actions";
import { requireMerchant } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";
import { getMerchantDriverAssignmentSetting } from "@/lib/driver-management";

export const dynamic = "force-dynamic";

type MerchantCandidate = { driver_id: string; full_name: string | null; avatar_url: string | null; vehicle_type: string; vehicle_model: string; work_areas: string[]; last_seen_at: string };
type MerchantDriverActivity = { order_id: string; order_number: string; order_status: string; driver_id: string | null; driver_name: string | null; driver_avatar_url: string | null; vehicle_type: string | null; vehicle_model: string | null; last_seen_at: string | null };

export default async function MerchantDriversPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ db, vendor }, params] = await Promise.all([requireMerchant("/merchant/drivers"), searchParams]);
  const setting = await getMerchantDriverAssignmentSetting(db);
  if (setting.errorCode) throw new Error(`Merchant driver setting read failed (${setting.errorCode})`);
  if (!setting.enabled) return <section className="rounded-2xl border border-[var(--line)] bg-white p-5" dir="rtl"><h1 className="text-2xl font-black">سائقو الطلبات</h1><p className="mt-3 text-sm leading-6 text-[var(--muted)]">تعيين السائق من لوحة التاجر غير مفعّل حاليًا. يمكن للإدارة تفعيله من إعدادات التوصيل.</p><Link href="/merchant/orders" className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold">العودة إلى الطلبات</Link></section>;
  const [{ data: orders, error: ordersError }, { data: candidates, error: candidatesError }, { data: activity, error: activityError }] = await Promise.all([
    db.from("orders").select("id,order_number,status,created_at,driver_id").eq("vendor_id", vendor.id).in("status", ["ready", "out_for_delivery"]).order("created_at", { ascending: false }).limit(100),
    db.rpc("get_vendor_available_drivers_for_store", { p_vendor_id: vendor.id }),
    db.rpc("get_vendor_driver_activity", { p_vendor_id: vendor.id }),
  ]);
  if (ordersError || candidatesError || activityError) throw ordersError || candidatesError || activityError;
  const availableDrivers = (candidates ?? []) as MerchantCandidate[];
  const driverActivity = (activity ?? []) as MerchantDriverActivity[];
  const activityByOrder = new Map(driverActivity.map((item) => [item.order_id, item]));
  return <section dir="rtl"><h1 className="text-2xl font-black">سائقو الطلبات</h1><p className="mt-2 text-sm text-[var(--muted)]">يمكنك تعيين سائق متاح لطلب متجرك قبل بدء التوصيل. لا تظهر هنا طلبات المتاجر الأخرى أو عناوين العملاء.</p>{params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر تعيين السائق. تحقق من حالة الطلب وتوفر السائق.</p> : null}
    <section className="mt-5"><h2 className="text-lg font-extrabold">طلبات جاهزة للتعيين</h2>{orders?.length ? <div className="mt-3 grid gap-3">{orders.map((order) => { const current = activityByOrder.get(order.id); return <article key={order.id} className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><div><Link href={`/merchant/orders/${order.id}`} className="font-extrabold text-[var(--brand-orange)]">طلب {order.order_number}</Link><p className="mt-1 text-xs text-[var(--muted)]">{statusLabel(order.status)} · {new Date(order.created_at).toLocaleString("ar-EG")}{current?.driver_name ? ` · السائق الحالي: ${current.driver_name}` : ""}</p></div></div>{order.status === "ready" ? <form action={assignMerchantOrderDriver} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="order_id" value={order.id}/><select name="driver_id" required defaultValue={order.driver_id || ""} className="min-h-11 min-w-48 flex-1 rounded-xl border border-[var(--line)] px-3 text-sm"><option value="" disabled>اختر سائقًا متاحًا</option>{order.driver_id ? <option value={order.driver_id}>{current?.driver_name || "السائق الحالي"} · السائق الحالي</option> : null}{availableDrivers.map((driver) => <option key={driver.driver_id} value={driver.driver_id}>{driver.full_name || "سائق"} · {vehicleLabel(driver.vehicle_type)} {driver.vehicle_model}</option>)}</select><button disabled={!availableDrivers.length && !order.driver_id} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white disabled:opacity-50">تعيين أو تغيير السائق</button></form> : <p className="mt-3 text-xs text-[var(--muted)]">بدأ التوصيل؛ لا يمكن تغيير السائق من هذه المرحلة.</p>}</article>; })}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm">لا توجد طلبات جاهزة أو قيد التوصيل.</p>}</section>
    <section className="mt-6"><h2 className="text-lg font-extrabold">حركة السائقين لطلبات متجرك</h2>{driverActivity.length ? <div className="mt-3 grid gap-3">{driverActivity.map((item) => <article key={item.order_id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-white p-4"><div><Link href={`/merchant/orders/${item.order_id}`} className="font-bold">طلب {item.order_number}</Link><p className="mt-1 text-xs text-[var(--muted)]">{statusLabel(item.order_status)} · {item.driver_name || "لم يُعيّن سائق"}</p></div>{item.driver_id ? <span className="text-xs">{vehicleLabel(item.vehicle_type)} {item.vehicle_model || ""}{item.last_seen_at ? ` · تحديث ${new Date(item.last_seen_at).toLocaleTimeString("ar-EG")}` : " · بلا موقع حديث"}</span> : null}</article>)}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm">لا يوجد سجل توصيل بعد.</p>}</section>
  </section>;
}

function vehicleLabel(value: string | null) { return ({ motorcycle: "دراجة نارية", car: "سيارة", van: "نقل", bicycle: "دراجة", other: "مركبة" } as Record<string, string>)[value || ""] || "مركبة"; }
