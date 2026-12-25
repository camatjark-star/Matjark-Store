import { isValidCoordinates } from "@/lib/maps/contracts";
import { allowMapsRequest, hasSameOrigin, noStoreJson } from "@/lib/maps/request-security";
import { requireDriver } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return noStoreJson({ error: "الطلب غير مسموح." }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "بيانات الموقع غير صالحة." }, 400); }
  const value = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const available = value.available !== false;
  const point = { latitude: value.latitude, longitude: value.longitude };
  if (available && !isValidCoordinates(point)) return noStoreJson({ error: "الإحداثيات غير صالحة." }, 400);
  let context: Awaited<ReturnType<typeof requireDriver>>;
  try { context = await requireDriver("/driver"); }
  catch { return noStoreJson({ error: "يلزم تسجيل الدخول بحساب سائق معتمد." }, 401); }
  if (!allowMapsRequest(`driver-presence:${context.user.id}`, 18, 60_000, 2_500)) {
    return noStoreJson({ error: "يتم تحديث الموقع بسرعة كبيرة. حاول بعد قليل." }, 429);
  }
  const { error } = await context.db.rpc("set_driver_presence", {
    p_available: available, p_latitude: available ? point.latitude : null, p_longitude: available ? point.longitude : null,
  });
  if (error) return noStoreJson({ error: "تعذر حفظ موقعك. تحقق من الاتصال." }, 502);
  if (available) {
    const { data: activeOrder, error: activeOrderError } = await context.db.from("orders").select("id")
      .eq("driver_id", context.user.id).eq("status", "out_for_delivery").is("admin_deleted_at", null)
      .order("driver_assigned_at", { ascending: false }).limit(1).maybeSingle();
    if (activeOrderError) return noStoreJson({ error: "تم تحديث التوفر، لكن تعذر تحديث تتبع الطلب النشط." }, 502);
    if (activeOrder) {
      const { data: latest, error: latestError } = await context.db.from("delivery_tracking").select("id")
        .eq("order_id", activeOrder.id).eq("driver_id", context.user.id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (latestError) return noStoreJson({ error: "تعذر قراءة موقع التوصيل الحالي." }, 502);
      const tracking = { order_id: activeOrder.id, driver_id: context.user.id, latitude: point.latitude,
        longitude: point.longitude, created_at: new Date().toISOString() };
      const { error: trackingError } = latest
        ? await context.db.from("delivery_tracking").update(tracking).eq("id", latest.id).eq("order_id", activeOrder.id).eq("driver_id", context.user.id)
        : await context.db.from("delivery_tracking").insert(tracking);
      if (trackingError) return noStoreJson({ error: "تم تحديث التوفر، لكن تعذر حفظ موقع التوصيل النشط." }, 502);
    }
  }
  return noStoreJson({ updated: true, available });
}
