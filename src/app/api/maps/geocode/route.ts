import { authenticateMapsRequest, allowMapsRequest, hasSameOrigin, noStoreJson } from "@/lib/maps/request-security";
import { getServerMapsProvider } from "@/lib/maps/server-provider";
import { isValidCoordinates } from "@/lib/maps/contracts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return noStoreJson({ error: "الطلب غير مسموح." }, 403);
  const auth = await authenticateMapsRequest();
  if (!auth.ok) return auth.response;
  if (!allowMapsRequest(`geocode:${auth.context.user.id}`, 8, 60_000, 2_000)) {
    return noStoreJson({ error: "انتظر قليلًا قبل تحويل موقع آخر إلى عنوان." }, 429);
  }
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "الموقع المرسل غير صالح." }, 400); }
  const value = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const coordinates = { latitude: value.latitude, longitude: value.longitude };
  if (!isValidCoordinates(coordinates)) return noStoreJson({ error: "إحداثيات الموقع غير صالحة." }, 400);
  try {
    const place = await getServerMapsProvider().geocoding.reverse(coordinates);
    return noStoreJson({ place });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MAPS_PROVIDER_REQUEST_FAILED";
    if (code === "MAPS_PROVIDER_NOT_CONFIGURED" || code === "MAPS_SERVER_KEY_MISSING") {
      return noStoreJson({ error: "تحويل الموقع إلى عنوان غير مهيأ حاليًا." }, 503);
    }
    console.error("Maps reverse geocoding failed", { code });
    return noStoreJson({ error: "تعذر تحديد العنوان لهذا الموقع." }, 502);
  }
}

