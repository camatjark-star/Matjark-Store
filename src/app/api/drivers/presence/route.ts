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
  const point = { latitude: value.latitude, longitude: value.longitude };
  if (!isValidCoordinates(point)) return noStoreJson({ error: "الإحداثيات غير صالحة." }, 400);
  let context: Awaited<ReturnType<typeof requireDriver>>;
  try { context = await requireDriver("/driver"); }
  catch { return noStoreJson({ error: "يلزم تسجيل الدخول بحساب سائق معتمد." }, 401); }
  if (!allowMapsRequest(`driver-presence:${context.user.id}`, 18, 60_000, 2_500)) {
    return noStoreJson({ error: "يتم تحديث الموقع بسرعة كبيرة. حاول بعد قليل." }, 429);
  }
  const { error } = await context.db.rpc("set_driver_presence", {
    p_available: true, p_latitude: point.latitude, p_longitude: point.longitude,
  });
  if (error) return noStoreJson({ error: "تعذر حفظ موقعك. تحقق من الاتصال." }, 502);
  return noStoreJson({ updated: true });
}
