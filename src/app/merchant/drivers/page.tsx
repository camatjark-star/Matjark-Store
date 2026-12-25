import Link from "next/link";
import {
  assignMerchantStoreDriver,
  saveMerchantStoreDriver,
  setMerchantDeliveryDriverMode,
  setMerchantStoreDriverActive,
} from "@/app/actions";
import { requireMerchant } from "@/lib/auth";
import { statusLabel } from "@/lib/localization";
import { getMerchantDriverAssignmentSetting } from "@/lib/driver-management";

export const dynamic = "force-dynamic";

type StoreDriver = {
  id: string;
  vendor_id: string;
  full_name: string;
  phone: string;
  vehicle_type: string;
  vehicle_model: string;
  plate_number: string;
  is_active: boolean;
  created_at: string;
};
type DeliveryActivity = {
  order_id: string;
  order_number: string;
  order_status: string;
  delivery_driver_type: "platform" | "store";
  driver_id: string | null;
  driver_name: string | null;
  vehicle_type: string | null;
  vehicle_model: string | null;
  store_driver_id: string | null;
  last_seen_at: string | null;
};

export default async function MerchantDriversPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; mode_updated?: string; driver_saved?: string }>;
}) {
  const [{ db, vendor }, params] = await Promise.all([requireMerchant("/merchant/drivers"), searchParams]);
  const [settings, { data: modeRow, error: modeError }, { data: drivers, error: driversError }, { data: activity, error: activityError }] =
    await Promise.all([
      getMerchantDriverAssignmentSetting(db),
      db.from("vendors").select("delivery_driver_mode").eq("id", vendor.id).single(),
      db.rpc("get_vendor_store_drivers", { p_vendor_id: vendor.id }),
      db.rpc("get_vendor_delivery_activity", { p_vendor_id: vendor.id }),
    ]);
  if (settings.errorCode || modeError || driversError || activityError) {
    throw modeError || driversError || activityError || new Error("Store driver settings unavailable");
  }
  const mode = modeRow.delivery_driver_mode as "platform" | "store";
  const storeDrivers = (drivers ?? []) as StoreDriver[];
  const deliveryActivity = (activity ?? []) as DeliveryActivity[];
  const activityByOrder = new Map(deliveryActivity.map((item) => [item.order_id, item]));
  const { data: orders, error: ordersError } = await db
    .from("orders")
    .select("id,order_number,status,created_at,delivery_driver_type,driver_id,store_driver_id")
    .eq("vendor_id", vendor.id)
    .in("status", ["accepted", "preparing", "ready", "out_for_delivery"])
    .order("created_at", { ascending: false })
    .limit(100);
  if (ordersError) throw ordersError;

  return (
    <section dir="rtl">
      <h1 className="text-2xl font-black">التوصيل وسائقو المتجر</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
        تختار هنا طريقة التوصيل للطلبات الجديدة. طلبات سائقي المنصة توزّعها المنصة تلقائيًا ولا يعيّنها التاجر. سائقو المتجر
        الذين تضيفهم هنا لا يعملون إلا على طلبات متجرك.
      </p>
      {params.error ? (
        <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">
          {params.error === "mode_disabled"
            ? "إدارة سائقي المتجر متوقفة من إعدادات المنصة."
            : params.error === "driver_busy"
              ? "السائق لديه توصيل نشط حاليًا. أكمل أو أعد إسناد ذلك الطلب أولًا."
              : params.error === "driver_fields"
                ? "راجع الاسم والهاتف وبيانات المركبة."
                : "تعذر حفظ التغيير. تحقق من حالة الطلب وصلاحية الوصول ثم حاول مجددًا."}
        </p>
      ) : null}
      {params.mode_updated || params.driver_saved ? (
        <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ التحديث.</p>
      ) : null}

      <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4">
        <h2 className="font-extrabold">طريقة توصيل الطلبات الجديدة</h2>
        <form action={setMerchantDeliveryDriverMode} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-bold">
            نمط التوصيل
            <select name="delivery_driver_mode" defaultValue={mode} className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3">
              <option value="platform">سائقو المنصة — توزيع وقبول تلقائي</option>
              <option value="store" disabled={!settings.enabled}>سائقو متجري — إسناد يدوي من التاجر</option>
            </select>
          </label>
          <button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white">حفظ طريقة التوصيل</button>
        </form>
        {!settings.enabled ? <p className="mt-2 text-xs text-[var(--muted)]">إدارة سائقي المتجر غير مفعلة من إعدادات المنصة.</p> : null}
      </section>

      <section className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4">
        <h2 className="font-extrabold">سائقو متجري</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">هذه القائمة تخص متجرك ولا تتصل بحسابات سائقي المنصة أو توزيعهم.</p>
        <form action={saveMerchantStoreDriver} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="اسم السائق" name="full_name" required maxLength={100} />
          <Field label="رقم الهاتف" name="phone" type="tel" required maxLength={30} />
          <VehicleType />
          <Field label="طراز المركبة" name="vehicle_model" required maxLength={100} />
          <Field label="رقم اللوحة" name="plate_number" required maxLength={40} />
          <button className="min-h-11 self-end rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white">إضافة سائق المتجر</button>
        </form>
        {storeDrivers.length ? (
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {storeDrivers.map((driver) => (
              <article key={driver.id} className="rounded-xl border border-[var(--line)] p-3">
                <form action={saveMerchantStoreDriver} className="grid gap-2 sm:grid-cols-2">
                  <input type="hidden" name="store_driver_id" value={driver.id} />
                  <Field label="اسم السائق" name="full_name" defaultValue={driver.full_name} required maxLength={100} />
                  <Field label="رقم الهاتف" name="phone" type="tel" defaultValue={driver.phone} required maxLength={30} />
                  <VehicleType defaultValue={driver.vehicle_type} />
                  <Field label="طراز المركبة" name="vehicle_model" defaultValue={driver.vehicle_model} required maxLength={100} />
                  <Field label="رقم اللوحة" name="plate_number" defaultValue={driver.plate_number} required maxLength={40} />
                  <div className="flex items-end gap-2">
                    <button className="min-h-10 flex-1 rounded-lg border border-[var(--line)] px-3 text-sm font-bold">حفظ بيانات السائق</button>
                  </div>
                </form>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-xs">
                  <span>{driver.is_active ? "نشط" : "متوقف"} · {driver.phone}</span>
                  <form action={setMerchantStoreDriverActive}>
                    <input type="hidden" name="store_driver_id" value={driver.id} />
                    <input type="hidden" name="is_active" value={driver.is_active ? "false" : "true"} />
                    <button className="min-h-9 rounded-lg px-3 font-bold text-[var(--brand-orange)]">
                      {driver.is_active ? "إيقاف" : "تفعيل"}
                    </button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="mt-4 rounded-xl bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">لم تضف سائقين لهذا المتجر بعد.</p>}
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-extrabold">طلبات التوصيل</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">لا يمكن للتاجر اختيار سائق منصة أو رؤية طلبات المتاجر الأخرى.</p>
        {orders?.length ? (
          <div className="mt-3 grid gap-3">
            {orders.map((order) => {
              const item = activityByOrder.get(order.id);
              const isStoreDelivery = order.delivery_driver_type === "store";
              const currentStoreDriver = order.store_driver_id ? storeDrivers.find((driver) => driver.id === order.store_driver_id) : null;
              return (
                <article key={order.id} className="rounded-2xl border border-[var(--line)] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link href={"/merchant/orders/" + order.id} className="font-extrabold text-[var(--brand-orange)]">طلب {order.order_number}</Link>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {statusLabel(order.status)} · {new Date(order.created_at).toLocaleString("ar-EG")}
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold">
                      {isStoreDelivery ? "سائق المتجر" : "توزيع المنصة"}
                    </span>
                  </div>
                  {isStoreDelivery && order.status === "ready" ? (
                    <form action={assignMerchantStoreDriver} className="mt-3 flex flex-wrap gap-2">
                      <input type="hidden" name="order_id" value={order.id} />
                      <select name="driver_id" required defaultValue={order.store_driver_id || ""} className="min-h-11 min-w-48 flex-1 rounded-xl border border-[var(--line)] px-3 text-sm">
                        <option value="" disabled>{storeDrivers.some((driver) => driver.is_active) ? "اختر سائقًا من متجرك" : "أضف سائقًا نشطًا أولًا"}</option>
                        {storeDrivers.filter((driver) => driver.is_active).map((driver) => (
                          <option key={driver.id} value={driver.id}>{driver.full_name} · {driver.vehicle_type} {driver.vehicle_model}</option>
                        ))}
                        {currentStoreDriver && !currentStoreDriver.is_active ? <option value={currentStoreDriver.id}>{currentStoreDriver.full_name} · السائق الحالي</option> : null}
                      </select>
                      <button disabled={!storeDrivers.some((driver) => driver.is_active)} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white disabled:opacity-50">
                        إسناد طلب المتجر
                      </button>
                    </form>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--muted)]">
                      {isStoreDelivery
                        ? "سائق المتجر: " + (item?.driver_name || currentStoreDriver?.full_name || "لم يعيّن بعد")
                        : item?.driver_name
                          ? "سائق المنصة: " + item.driver_name + (item.last_seen_at ? " · آخر تحديث " + new Date(item.last_seen_at).toLocaleTimeString("ar-EG") : "")
                          : "يتولى نظام المنصة عرض الطلب على السائقين المتاحين. لا يلزم إجراء من التاجر."}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : <p className="mt-3 rounded-xl bg-white p-5 text-sm text-[var(--muted)]">لا توجد طلبات توصيل جاهزة أو نشطة.</p>}
      </section>
    </section>
  );
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...inputProps } = props;
  return <label className="grid gap-1.5 text-sm font-bold">{label}<input className="min-h-10 rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-normal" {...inputProps} /></label>;
}

function VehicleType({ defaultValue = "motorcycle" }: { defaultValue?: string }) {
  return <label className="grid gap-1.5 text-sm font-bold">
    نوع المركبة
    <select name="vehicle_type" defaultValue={defaultValue} className="min-h-10 rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-normal">
      <option value="motorcycle">دراجة نارية</option><option value="car">سيارة</option><option value="van">سيارة نقل</option><option value="bicycle">دراجة</option><option value="other">أخرى</option>
    </select>
  </label>;
}
