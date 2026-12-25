import Link from "next/link";
import { assignDriverToOrder, setDriverEarning } from "@/app/actions";
import { ActiveDriversMap, type ActiveDriverMapPoint } from "@/components/maps/active-drivers-map";
import { requireAdminPermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

type AvailableDriver = { driver_id: string; full_name: string | null; vehicle_model: string; work_areas: string[] };
type AssignableOrder = { order_id: string; order_number: string; city: string | null; region: string | null; store_name: string; driver_id: string | null; dispatch_status: string; attempt_count: number };
type DriverProfileRow = { user_id: string; application_id: string; availability_status: string; last_latitude: number | null; last_longitude: number | null; last_seen_at: string | null; work_areas: string[] };

export default async function AdminDriversPage({ searchParams }: { searchParams: Promise<{ error?: string; earning_saved?: string; driver_updated?: string; driver_error?: string }> }) {
  const { db } = await requireAdminPermission("drivers.manage", "/admin/drivers");
  const [params, applicationsResult, driverProfilesResult, assignableResult, candidatesResult, activeOrdersResult] = await Promise.all([
    searchParams,
    db.from("driver_applications").select("id,applicant_id,full_name,phone,governorate,district,status,review_note,created_at,updated_at").order("updated_at", { ascending: false }).limit(200),
    db.from("driver_profiles").select("user_id,application_id,availability_status,last_latitude,last_longitude,last_seen_at,work_areas").order("last_seen_at", { ascending: false }).limit(500),
    db.rpc("get_platform_driver_manual_queue"),
    db.rpc("get_driver_available_for_admin"),
    db.from("orders").select("driver_id,status").not("driver_id", "is", null).in("status", ["ready", "out_for_delivery"]).limit(1000),
  ]);
  if (applicationsResult.error) throw applicationsResult.error;
  if (driverProfilesResult.error) throw driverProfilesResult.error;
  if (assignableResult.error || candidatesResult.error) throw assignableResult.error || candidatesResult.error;
  if (activeOrdersResult.error) throw activeOrdersResult.error;
  const availableDrivers = (candidatesResult.data ?? []) as AvailableDriver[];
  const assignableOrders = (assignableResult.data ?? []) as AssignableOrder[];
  const driverIds = (driverProfilesResult.data ?? []).map((driver) => driver.user_id);
  const { data: profiles, error: profilesError } = driverIds.length ? await db.from("profiles").select("id,full_name,email,is_active").in("id", driverIds) : { data: [], error: null };
  if (profilesError) throw profilesError;
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const driverRows = (driverProfilesResult.data ?? []) as DriverProfileRow[];
  const applicationIdByDriverId = new Map(driverRows.map((driver) => [driver.user_id, driver.application_id]));
  const busyDriverIds = new Set((activeOrdersResult.data ?? []).map((order) => order.driver_id).filter(Boolean));
  const freshAvailableCount = availableDrivers.length;
  const availableDriverIds = new Set(availableDrivers.map((driver) => driver.driver_id));
  const mapDrivers: ActiveDriverMapPoint[] = driverRows.filter((driver) => {
    const profile = profileById.get(driver.user_id);
    return profile?.is_active && availableDriverIds.has(driver.user_id) && driver.last_latitude !== null && driver.last_longitude !== null;
  }).map((driver) => ({ id: driver.user_id, name: profileById.get(driver.user_id)?.full_name || "سائق", latitude: Number(driver.last_latitude), longitude: Number(driver.last_longitude), seenAt: driver.last_seen_at! }));
  const deliveredOrders = (await db.from("orders").select("id,order_number,driver_id,created_at").eq("status", "delivered").not("driver_id", "is", null).order("created_at", { ascending: false }).limit(100)).data ?? [];
  const earnedOrderIds = deliveredOrders.map((order) => order.id);
  const { data: earnings, error: earningsError } = earnedOrderIds.length
    ? await db.from("driver_earnings").select("order_id,amount,status").in("order_id", earnedOrderIds)
    : { data: [], error: null };
  if (earningsError) throw earningsError;
  const earningByOrder = new Map((earnings ?? []).map((entry) => [entry.order_id, entry]));
  const applications = applicationsResult.data ?? [];
  const pending = applications.filter((app) => app.status === "pending").length;
  const queryError = params.error || params.driver_error ? "تعذر تنفيذ العملية. راجع الحالة والصلاحية ثم حاول مجددًا." : null;

  return <section dir="rtl">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black">إدارة السائقين</h1><p className="mt-1 text-sm text-[var(--muted)]">الطلبات والمستندات والتوفر والمستحقات اليدوية.</p></div><Link href="/driver/register" className="min-h-10 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold">صفحة التقديم</Link></div>
    {queryError ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">{queryError}</p> : null}{params.earning_saved || params.driver_updated ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ مستحق السائق.</p> : null}
    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Stat label="طلبات قيد المراجعة" value={String(pending)}/><Stat label="حسابات السائقين" value={String(driverRows.length)}/><Stat label="متاحون الآن" value={String(freshAvailableCount)}/><Stat label="توصيلات نشطة" value={String(busyDriverIds.size)}/></div>
    <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-3 sm:p-4"><h2 className="mb-3 font-extrabold">مواقع السائقين المتاحين</h2><ActiveDriversMap drivers={mapDrivers}/></section>
    <section className="mt-6"><h2 className="text-lg font-extrabold">حسابات السائقين</h2>{driverRows.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{driverRows.map((driver) => { const profile = profileById.get(driver.user_id); const busy = busyDriverIds.has(driver.user_id); const state = !profile?.is_active ? "موقوف" : busy ? "مشغول" : availableDriverIds.has(driver.user_id) ? "متاح" : "غير متاح"; return <Link key={driver.user_id} href={`/admin/drivers/${driver.application_id}`} className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="flex items-center justify-between gap-3"><b>{profile?.full_name || profile?.email || "سائق"}</b><span className="rounded-full bg-[var(--surface)] px-2 py-1 text-xs font-bold">{state}</span></div><p className="mt-2 text-xs text-[var(--muted)]">{driver.work_areas.join("، ") || "لم تحدد مناطق العمل"}</p><p className="mt-1 text-xs text-[var(--muted)]">{driver.last_seen_at ? `آخر تحديث ${new Date(driver.last_seen_at).toLocaleString("ar-EG")}` : "لا يوجد موقع حديث"}</p></Link>; })}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm">لا توجد حسابات سائقين معتمدة.</p>}</section>    <section className="mt-6"><h2 className="text-lg font-extrabold">طلبات الانضمام</h2>{applications.length ? <div className="mt-3 grid gap-3">{applications.map((app) => <Link key={app.id} href={`/admin/drivers/${app.id}`} className="rounded-2xl border border-[var(--line)] bg-white p-4 hover:border-[var(--brand-orange)]"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-extrabold">{app.full_name}</h3><p className="mt-1 text-sm text-[var(--muted)]">{app.phone} · {app.governorate} / {app.district}</p></div><span className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold">{applicationStatus(app.status)}</span></div>{app.review_note ? <p className="mt-2 text-sm text-[var(--muted)]">ملاحظة: {app.review_note}</p> : null}</Link>)}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm">لا توجد طلبات.</p>}</section>
    <section className="mt-6"><h2 className="text-lg font-extrabold">تدخل الإدارة في توزيع سائقي المنصة</h2><p className="mt-1 text-sm text-[var(--muted)]">تصل الطلبات هنا بعد عدم توفر سائق أو رفض العروض أو انتهاء مهلتها. اختر سائق منصة متاحًا لتعيينه يدويًا.</p>{assignableOrders.length ? <div className="mt-3 grid gap-3">{assignableOrders.map((order) => { const eligible = availableDrivers.filter((driver) => driver.work_areas.some((area) => [order.city, order.region].filter((place): place is string => Boolean(place)).some((place) => place.trim().toLowerCase() === area.trim().toLowerCase()))); const assigned = order.driver_id ? profileById.get(order.driver_id) : null; return <form key={order.order_id} action={assignDriverToOrder} className="grid gap-2 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><input type="hidden" name="order_id" value={order.order_id}/><input type="hidden" name="return_to" value="/admin/drivers"/><div><span className="font-bold">طلب {order.order_number}</span><p className="mt-1 text-xs text-[var(--muted)]">{order.store_name} · {order.city || order.region || "منطقة غير محددة"} · محاولات العرض: {order.attempt_count}{assigned ? ` · السائق: ${assigned.full_name || "سائق"}` : " · بانتظار التعيين اليدوي"}</p></div><select name="driver_id" required defaultValue={order.driver_id || ""} className="min-h-10 rounded-lg border border-[var(--line)] px-2 text-sm"><option value="" disabled>{eligible.length ? "اختر سائق منصة متاحًا" : "لا يوجد سائق متاح في المنطقة"}</option>{eligible.map((driver) => <option key={driver.driver_id} value={driver.driver_id}>{driver.full_name || "سائق"} · {driver.vehicle_model}</option>)}</select><button disabled={!eligible.length} className="min-h-10 rounded-lg bg-[var(--brand-orange)] px-3 text-sm font-bold text-white disabled:opacity-50">إسناد يدوي</button></form>; })}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm">لا توجد طلبات تنتظر تدخل الإدارة حاليًا.</p>}</section>
    <section className="mt-7"><h2 className="text-lg font-extrabold">تعيين المستحق لكل طلب مكتمل</h2><p className="mt-1 text-sm text-[var(--muted)]">لا تستخدم المنصة نسبة افتراضية؛ المبلغ وحالة الصرف يحددهما المدير هنا لكل طلب.</p>{deliveredOrders.length ? <div className="mt-3 grid gap-3">{deliveredOrders.map((order) => { const earning = earningByOrder.get(order.id); const driver = profileById.get(order.driver_id!); return <form key={order.id} action={setDriverEarning} className="grid gap-2 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[1fr_9rem_9rem_1fr_auto] sm:items-end"><input type="hidden" name="order_id" value={order.id}/><div><Link href={`/admin/drivers/${applicationIdByDriverId.get(order.driver_id!) || order.driver_id}`} className="font-bold text-[var(--brand-orange)]">{order.order_number}</Link><p className="mt-1 text-xs text-[var(--muted)]">{driver?.full_name || "السائق"}</p></div><label className="grid gap-1 text-xs font-bold">المبلغ (ج.م)<input name="amount" type="number" min="0" max="100000000" step="0.01" required defaultValue={earning?.amount ?? ""} className="min-h-10 rounded-lg border border-[var(--line)] px-2 text-sm"/></label><label className="grid gap-1 text-xs font-bold">الحالة<select name="earning_status" defaultValue={earning?.status || "pending"} className="min-h-10 rounded-lg border border-[var(--line)] px-2 text-sm"><option value="pending">قيد الصرف</option><option value="paid">تم الصرف</option></select></label><label className="grid gap-1 text-xs font-bold">ملاحظة<input name="admin_note" maxLength={1000} className="min-h-10 rounded-lg border border-[var(--line)] px-2 text-sm"/></label><button className="min-h-10 rounded-lg bg-[var(--brand-orange)] px-3 text-sm font-bold text-white">حفظ</button></form>; })}</div> : <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm">لا توجد طلبات مكتملة لها سائق حتى الآن.</p>}</section>
  </section>;
}

function Stat({ label, value }: { label: string; value: string }) { return <article className="rounded-2xl border border-[var(--line)] bg-white p-4"><p className="text-xs text-[var(--muted)]">{label}</p><p className="mt-1 text-2xl font-black">{value}</p></article>; }
function applicationStatus(status: string) { return ({ pending: "قيد المراجعة", needs_info: "مطلوب استكمال", approved: "مقبول", rejected: "مرفوض" } as Record<string, string>)[status] || status; }
