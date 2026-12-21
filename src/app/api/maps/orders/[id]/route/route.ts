import { allowMapsRequest, getAuthorizedMapsOrder, hasSameOrigin, noStoreJson } from "@/lib/maps/request-security";
import { getServerMapsProvider } from "@/lib/maps/server-provider";
import { isValidCoordinates } from "@/lib/maps/contracts";
import { cacheOrderLocations, getCachedOrderLocations } from "@/lib/maps/location-cache";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasSameOrigin(_request)) return noStoreJson({ error: "الطلب غير مسموح." }, 403);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return noStoreJson({ error: "الطلب غير متاح." }, 404);
  const access = await getAuthorizedMapsOrder(id);
  if (!access.ok) return access.response;
  const { context } = access;
  if (context.profile.role === "driver" && !["ready", "out_for_delivery"].includes(context.order.status)) {
    return noStoreJson({ error: "انتهت صلاحية عرض بيانات التوصيل لهذا الطلب." }, 404);
  }
  if (!allowMapsRequest(`route:${context.user.id}:${id}`, 12, 60_000, 3_000)) {
    return noStoreJson({ error: "تم تكرار طلب المسار بسرعة. انتظر لحظات ثم أعد المحاولة." }, 429);
  }
  let safeLocationData: Record<string, unknown> | null = null;
  try {
    const addressDb = context.profile.role === "driver" ? context.serviceDb : context.db;
    const [{ data: vendor, error: vendorError }, addressResult, trackingResult] = await Promise.all([
      context.db.from("vendors").select("business_name,store_address,city,region,latitude,longitude").eq("id", context.order.vendor_id).maybeSingle(),
      context.order.address_id
        ? addressDb
          ? addressDb.from("addresses").select("line1,line2,city,latitude,longitude").eq("id", context.order.address_id).eq("user_id", context.order.customer_id).maybeSingle()
          : Promise.resolve({ data: null, error: null })
        : Promise.resolve({ data: null, error: null }),
      context.order.driver_id && context.order.status === "out_for_delivery"
        ? context.db.from("delivery_tracking").select("latitude,longitude,created_at").eq("order_id", id).eq("driver_id", context.order.driver_id).order("created_at", { ascending: false }).limit(1).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (vendorError || addressResult.error || trackingResult.error) throw new Error("MAPS_ORDER_DATA_FAILED");
    const address = addressResult.data;
    const latestTracking = trackingResult.data;
    const locationSource = {
      vendor: [vendor?.store_address, vendor?.city, vendor?.region, vendor?.latitude, vendor?.longitude],
      address: address ? [address.line1, address.line2, address.city, address.latitude, address.longitude] : null,
    };
    const cachedLocations = getCachedOrderLocations(context.user.id, id, locationSource);
    let pickup = isValidCoordinates({ latitude: Number(vendor?.latitude), longitude: Number(vendor?.longitude) })
      ? { latitude: Number(vendor?.latitude), longitude: Number(vendor?.longitude) }
      : null;
    let dropoff = isValidCoordinates({ latitude: Number(address?.latitude), longitude: Number(address?.longitude) })
      ? { latitude: Number(address?.latitude), longitude: Number(address?.longitude) }
      : null;
    pickup ??= cachedLocations?.pickup ?? null;
    dropoff ??= cachedLocations?.dropoff ?? null;
    let geocodingFailed = false;
    const freshTracking = latestTracking && Date.now() - new Date(latestTracking.created_at).getTime() < 45 * 60_000;
    const driverLocation = context.order.status === "out_for_delivery" && freshTracking
      && isValidCoordinates({ latitude: Number(latestTracking.latitude), longitude: Number(latestTracking.longitude) })
      ? { latitude: Number(latestTracking.latitude), longitude: Number(latestTracking.longitude), updatedAt: latestTracking.created_at }
      : null;

    let maps: ReturnType<typeof getServerMapsProvider> | null = null;
    if ((!pickup && vendor?.store_address) || (!dropoff && address)) {
      try { maps = getServerMapsProvider(); } catch { geocodingFailed = true; }
    }
    if (maps) {
      const [resolvedPickup, resolvedDropoff] = await Promise.all([
        !pickup && vendor?.store_address
          ? maps.geocoding.forward([vendor.store_address, vendor.city, vendor.region, "Egypt"].filter(Boolean).join(", ")).catch(() => null)
          : Promise.resolve(null),
        !dropoff && address
          ? maps.geocoding.forward([address.line1, address.line2, address.city, "Egypt"].filter(Boolean).join(", ")).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (resolvedPickup) pickup = resolvedPickup.coordinates;
      if (resolvedDropoff) dropoff = resolvedDropoff.coordinates;
      if ((!pickup && vendor?.store_address) || (!dropoff && address)) geocodingFailed = true;
    }
    cacheOrderLocations(context.user.id, id, locationSource, { pickup, dropoff });
    const common = {
      pickup,
      pickupLabel: vendor?.business_name || "المتجر",
      pickupAddress: vendor?.store_address || null,
      dropoff,
      dropoffLabel: "عنوان التسليم",
      dropoffAddress: address ? [address.line1, address.line2, address.city].filter(Boolean).join("، ") : null,
      driverLocation,
      status: context.order.status,
    };
    safeLocationData = common;
    const origin = driverLocation ?? pickup;
    if (!origin || !dropoff) {
      const message = context.profile.role === "driver" && context.order.address_id && !address
        ? "تعذر تحميل عنوان التسليم لهذا الطلب. تحقق من إعداد خدمة الخادم."
        : geocodingFailed
          ? "تعذر تحديد موقع عنوان التسليم. تحقق من خدمة العناوين أو أضف العنوان يدويًا من جديد."
          : "أضف موقع المتجر وعنوان التسليم لاحتساب المسافة ووقت الوصول.";
      return noStoreJson({ ...common, route: null, routeUnavailable: true, message }, 200);
    }
    maps ??= getServerMapsProvider();
    const route = await maps.routes.computeRoute(origin, dropoff);
    return noStoreJson({ ...common, route, routeOrigin: origin, routeUnavailable: false });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MAPS_PROVIDER_REQUEST_FAILED";
    if (code === "MAPS_PROVIDER_NOT_CONFIGURED" || code === "MAPS_SERVER_KEY_MISSING") {
      return noStoreJson({ ...(safeLocationData ?? {}), route: null, routeUnavailable: true, message: "الخريطة متاحة، لكن حساب المسافة ووقت الوصول غير مهيأ بعد." });
    }
    console.error("Maps route calculation failed", { code });
    return noStoreJson({ ...(safeLocationData ?? {}), route: null, routeUnavailable: true, message: "تعذر حساب المسافة ووقت الوصول. تحقق من الاتصال وحاول مجددًا." });
  }
}

