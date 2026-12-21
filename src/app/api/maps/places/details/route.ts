import { authenticateMapsRequest, allowMapsRequest, hasSameOrigin, noStoreJson } from "@/lib/maps/request-security";
import { getServerMapsProvider } from "@/lib/maps/server-provider";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return noStoreJson({ error: "الطلب غير مسموح." }, 403);
  const auth = await authenticateMapsRequest();
  if (!auth.ok) return auth.response;
  if (!allowMapsRequest(`place-details:${auth.context.user.id}`, 12, 60_000, 500)) {
    return noStoreJson({ error: "انتظر قليلًا قبل اختيار عنوان آخر." }, 429);
  }
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "العنوان المحدد غير صالح." }, 400); }
  const value = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const placeId = typeof value.placeId === "string" ? value.placeId.trim().slice(0, 300) : "";
  const sessionToken = typeof value.sessionToken === "string" ? value.sessionToken : "";
  if (!placeId || !/^[\w-]{16,80}$/.test(sessionToken)) return noStoreJson({ error: "العنوان المحدد غير صالح." }, 400);
  try {
    const place = await getServerMapsProvider().places.getPlace(placeId, sessionToken);
    return noStoreJson({ place });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MAPS_PROVIDER_REQUEST_FAILED";
    if (code === "MAPS_PROVIDER_NOT_CONFIGURED" || code === "MAPS_SERVER_KEY_MISSING") {
      return noStoreJson({ error: "البحث بالعناوين غير مهيأ حاليًا." }, 503);
    }
    console.error("Maps place details failed", { code });
    return noStoreJson({ error: "تعذر تحميل تفاصيل العنوان المحدد." }, 502);
  }
}

