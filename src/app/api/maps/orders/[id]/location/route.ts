import { getAuthorizedMapsOrder, hasSameOrigin, noStoreJson, allowMapsRequest } from "@/lib/maps/request-security";
import { isValidCoordinates } from "@/lib/maps/contracts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasSameOrigin(request)) return noStoreJson({ error: "الطلب غير مسموح." }, 403);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return noStoreJson({ error: "الطلب غير متاح." }, 404);
  const access = await getAuthorizedMapsOrder(id);
  if (!access.ok) return access.response;
  const { context } = access;
  if (context.profile.role !== "driver" || context.order.driver_id !== context.user.id) {
    return noStoreJson({ error: "تحديث الموقع متاح للسائق المعيّن للطلب فقط." }, 403);
  }
  if (context.order.status !== "out_for_delivery") {
    return noStoreJson({ error: "تبدأ مشاركة الموقع عند خروج الطلب للتوصيل." }, 409);
  }
  if (!allowMapsRequest(`location:${context.user.id}:${id}`, 60, 60_000, 4_000)) {
    return noStoreJson({ error: "يتم تحديث الموقع بسرعة كبيرة. انتظر لحظات ثم أعد المحاولة." }, 429);
  }
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "بيانات الموقع غير صالحة." }, 400); }
  const value = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const point = { latitude: value.latitude, longitude: value.longitude };
  if (!isValidCoordinates(point)) return noStoreJson({ error: "الإحداثيات المرسلة غير صالحة." }, 400);
  const heading = value.heading === null || value.heading === undefined ? null : Number(value.heading);
  const speed = value.speed === null || value.speed === undefined ? null : Number(value.speed);
  if ((heading !== null && (!Number.isFinite(heading) || heading < 0 || heading > 360))
      || (speed !== null && (!Number.isFinite(speed) || speed < 0 || speed > 100))) {
    return noStoreJson({ error: "بيانات اتجاه الحركة غير صالحة." }, 400);
  }
  const values = {
    order_id: id,
    driver_id: context.user.id,
    latitude: point.latitude,
    longitude: point.longitude,
    heading,
    speed,
    created_at: new Date().toISOString(),
  };
  const { data: latest, error: latestError } = await context.db.from("delivery_tracking")
    .select("id")
    .eq("order_id", id)
    .eq("driver_id", context.user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestError) return noStoreJson({ error: "تعذر قراءة موقع التوصيل الحالي." }, 502);
  const { data, error } = latest
    ? await context.db.from("delivery_tracking").update(values).eq("id", latest.id).eq("order_id", id).eq("driver_id", context.user.id).select("latitude,longitude,created_at").single()
    : await context.db.from("delivery_tracking").insert(values).select("latitude,longitude,created_at").single();
  if (error || !data) {
    return noStoreJson({ error: "تعذر حفظ موقع السائق. تحقق من الاتصال ثم حاول مجددًا." }, 502);
  }
  const { error: presenceError } = await context.db.rpc("set_driver_presence", {
    p_available: true, p_latitude: point.latitude, p_longitude: point.longitude,
  });
  if (presenceError) {
    console.error("Driver presence update failed", { code: presenceError.code });
    return noStoreJson({ error: "تعذر تحديث حالة موقع السائق. أعد المحاولة عند استقرار الاتصال." }, 502);
  }
  return noStoreJson({ location: { latitude: Number(data.latitude), longitude: Number(data.longitude), updatedAt: data.created_at } }, latest ? 200 : 201);
}

