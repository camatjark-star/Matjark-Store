import { requireDriver } from "@/lib/auth";
import { allowMapsRequest, noStoreJson } from "@/lib/maps/request-security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type DemandArea = {
  center_latitude: number;
  center_longitude: number;
  intensity: number;
};

export async function GET() {
  let context: Awaited<ReturnType<typeof requireDriver>>;
  try {
    context = await requireDriver("/driver/map");
  } catch {
    return noStoreJson({ error: "يلزم تسجيل الدخول بحساب سائق معتمد." }, 401);
  }

  if (!allowMapsRequest(`driver-demand-areas:${context.user.id}`, 10, 60_000, 30_000)) {
    return noStoreJson({ error: "يتم تحديث مناطق الطلب بسرعة كبيرة. حاول بعد قليل." }, 429);
  }

  const { data, error } = await context.db.rpc("get_platform_driver_demand_areas");
  if (error) {
    if (error.code === "42501") {
      return noStoreJson({ error: "مناطق الطلب متاحة لسائقي المنصة المعتمدين فقط." }, 403);
    }
    console.error("Platform driver demand areas lookup failed", { code: error.code });
    return noStoreJson({ error: "تعذر تحميل مناطق الطلب الآن. حاول مجددًا." }, 503);
  }

  const areas = ((data ?? []) as DemandArea[]).filter((area) =>
    Number.isFinite(area.center_latitude)
    && area.center_latitude >= -90
    && area.center_latitude <= 90
    && Number.isFinite(area.center_longitude)
    && area.center_longitude >= -180
    && area.center_longitude <= 180
    && Number.isInteger(area.intensity)
    && area.intensity >= 1
    && area.intensity <= 4
  );

  return noStoreJson({ areas });
}
