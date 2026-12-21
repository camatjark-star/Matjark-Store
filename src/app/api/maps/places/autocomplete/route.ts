import { authenticateMapsRequest, allowMapsRequest, hasSameOrigin, noStoreJson } from "@/lib/maps/request-security";
import { getServerMapsProvider } from "@/lib/maps/server-provider";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return noStoreJson({ error: "الطلب غير مسموح." }, 403);
  const auth = await authenticateMapsRequest();
  if (!auth.ok) return auth.response;
  if (!allowMapsRequest(`places:${auth.context.user.id}`, 24, 60_000, 250)) {
    return noStoreJson({ error: "انتظر قليلًا قبل تكرار البحث عن العناوين." }, 429);
  }
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "نص البحث غير صالح." }, 400); }
  const value = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const input = typeof value.input === "string" ? value.input.trim().slice(0, 120) : "";
  const sessionToken = typeof value.sessionToken === "string" ? value.sessionToken : "";
  if (input.length < 3 || !/^[\w-]{16,80}$/.test(sessionToken)) {
    return noStoreJson({ error: "اكتب ثلاثة أحرف على الأقل للبحث عن العنوان." }, 400);
  }
  try {
    const places = await getServerMapsProvider().places.autocomplete(input, sessionToken);
    return noStoreJson({ suggestions: places });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MAPS_PROVIDER_REQUEST_FAILED";
    if (code === "MAPS_PROVIDER_NOT_CONFIGURED" || code === "MAPS_SERVER_KEY_MISSING") {
      return noStoreJson({ error: "البحث بالعناوين غير مهيأ حاليًا." }, 503);
    }
    console.error("Maps places autocomplete failed", { code });
    return noStoreJson({ error: "تعذر البحث عن العنوان. تحقق من الاتصال وحاول مجددًا." }, 502);
  }
}

