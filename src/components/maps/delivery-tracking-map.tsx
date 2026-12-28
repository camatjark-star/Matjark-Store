"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/browser";
import { loadGoogleMaps } from "@/lib/maps/google-js-loader";
import { decodeEncodedPolyline } from "@/lib/maps/polyline";
import type { Coordinates, MapsRoute } from "@/lib/maps/contracts";

type DriverLocation = Coordinates & { updatedAt: string };
type MapData = {
  pickup: Coordinates | null;
  pickupLabel: string;
  pickupAddress: string | null;
  dropoff: Coordinates | null;
  dropoffLabel: string;
  dropoffAddress: string | null;
  driverLocation: DriverLocation | null;
  route: MapsRoute | null;
  status?: string;
  routeOrigin?: Coordinates;
  routeUnavailable?: boolean;
  message?: string;
};
type MapError = { error?: string; code?: string };
type LoadedMap = Awaited<ReturnType<typeof loadGoogleMaps>>;
type Marker = InstanceType<LoadedMap["Marker"]>;
type Polyline = InstanceType<LoadedMap["Polyline"]>;

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() { return navigator.onLine; }
function getServerOnlineSnapshot() { return true; }

function metersBetween(left: Coordinates, right: Coordinates) {
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const latDelta = toRadians(right.latitude - left.latitude);
  const lngDelta = toRadians(right.longitude - left.longitude);
  const a = Math.sin(latDelta / 2) ** 2
    + Math.cos(toRadians(left.latitude)) * Math.cos(toRadians(right.latitude)) * Math.sin(lngDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(meters: number) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} كم` : `${Math.round(meters)} م`;
}

function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} ساعة و${minutes % 60} دقيقة` : `${minutes} دقيقة`;
}

function geolocationError(error: GeolocationPositionError) {
  if (error.code === error.PERMISSION_DENIED) return "تم رفض صلاحية الموقع. اسمح للمتصفح بالوصول للموقع ثم أعد المحاولة.";
  if (error.code === error.POSITION_UNAVAILABLE) return "تعذر تحديد موقع الجهاز الآن. تحقق من تشغيل خدمات الموقع.";
  if (error.code === error.TIMEOUT) return "استغرق تحديد الموقع وقتًا طويلًا. أعد المحاولة.";
  return "تعذر تحديد موقع السائق.";
}

async function fetchRoute(orderId: string) {
  const response = await fetch(`/api/maps/orders/${encodeURIComponent(orderId)}/route`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
  });
  const data = await response.json() as MapData & MapError;
  if (!response.ok) throw new Error(data.error || "تعذر تحميل مسار التوصيل.");
  return data;
}

export function OrderDeliveryMap({ orderId, allowDriverLocation = false, shareLocation = false }: {
  orderId: string;
  allowDriverLocation?: boolean;
  shareLocation?: boolean;
}) {
  const elementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<InstanceType<LoadedMap["Map"]> | null>(null);
  const mapsRef = useRef<LoadedMap | null>(null);
  const markersRef = useRef<{ pickup?: Marker; dropoff?: Marker; driver?: Marker }>({});
  const currentDeviceAccuracyCircleRef = useRef<InstanceType<LoadedMap["Circle"]> | null>(null);
  const currentDeviceDotRef = useRef<InstanceType<LoadedMap["Circle"]> | null>(null);
  const lineRef = useRef<Polyline | null>(null);
  const routeRequestRef = useRef<Promise<MapData> | null>(null);
  const watchRef = useRef<number | null>(null);
  const latestSentRef = useRef<{ time: number; point: Coordinates | null }>({ time: 0, point: null });
  const latestRouteRef = useRef<{ time: number; origin: Coordinates | null }>({ time: 0, origin: null });
  const [data, setData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [sharing, setSharing] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapType, setMapType] = useState<"roadmap" | "satellite">("roadmap");
  const [locating, setLocating] = useState(false);
  const [deviceLocated, setDeviceLocated] = useState(false);
  const online = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, getServerOnlineSnapshot);
  const dataLoaded = data !== null;
  const [attempt, setAttempt] = useState(0);

  const refreshRoute = useCallback(async () => {
    if (routeRequestRef.current) return routeRequestRef.current;
    const pending = fetchRoute(orderId).then((next) => {
      setData(next);
      latestRouteRef.current = { time: Date.now(), origin: next.routeOrigin ?? next.driverLocation ?? next.pickup };
      return next;
    }).finally(() => { routeRequestRef.current = null; });
    routeRequestRef.current = pending;
    return pending;
  }, [orderId]);

  useEffect(() => {
    let active = true;
    lineRef.current?.setMap(null);
    Object.values(markersRef.current).forEach((marker) => marker?.setMap(null));
    markersRef.current = {};
    currentDeviceAccuracyCircleRef.current?.setMap(null);
    currentDeviceDotRef.current?.setMap(null);
    currentDeviceAccuracyCircleRef.current = null;
    currentDeviceDotRef.current = null;
    mapRef.current = null;
    Promise.all([fetchRoute(orderId), loadGoogleMaps()])
      .then(([next, maps]) => {
        if (!active || !elementRef.current) return;
        setData(next);
        latestRouteRef.current = { time: Date.now(), origin: next.routeOrigin ?? next.driverLocation ?? next.pickup };
        const fallback = { lat: 30.0444, lng: 31.2357 };
        const initial = next.driverLocation ?? next.pickup ?? next.dropoff;
        const map = new maps.Map(elementRef.current, {
          center: initial ? { lat: initial.latitude, lng: initial.longitude } : fallback,
          zoom: initial ? 13 : 6,
          mapTypeId: "roadmap",
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          gestureHandling: "greedy",
        });
        mapRef.current = map;
        mapsRef.current = maps;
        setMapType("roadmap");
        markersRef.current.pickup = next.pickup ? new maps.Marker({ map, position: { lat: next.pickup.latitude, lng: next.pickup.longitude }, title: `الاستلام: ${next.pickupLabel}`, label: "م" }) : undefined;
        markersRef.current.dropoff = next.dropoff ? new maps.Marker({ map, position: { lat: next.dropoff.latitude, lng: next.dropoff.longitude }, title: "عنوان التسليم", label: "ت" }) : undefined;
        markersRef.current.driver = next.driverLocation ? new maps.Marker({ map, position: { lat: next.driverLocation.latitude, lng: next.driverLocation.longitude }, title: "موقع السائق", label: "س" }) : undefined;
        const bounds = new maps.LatLngBounds();
        [next.pickup, next.dropoff, next.driverLocation].filter((point): point is Coordinates => point !== null).forEach((point) => bounds.extend({ lat: point.latitude, lng: point.longitude }));
        if (next.pickup || next.dropoff || next.driverLocation) map.fitBounds(bounds, 48);
        setMapReady(true);
        setMessage(next.message || "");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setMessage(error instanceof Error ? error.message : "تعذر تشغيل الخريطة.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      if (watchRef.current !== null) navigator.geolocation?.clearWatch(watchRef.current);
      currentDeviceAccuracyCircleRef.current?.setMap(null);
      currentDeviceDotRef.current?.setMap(null);
      currentDeviceAccuracyCircleRef.current = null;
      currentDeviceDotRef.current = null;
      routeRequestRef.current = null;
    };
  }, [attempt, orderId]);

  useEffect(() => {
    if (!data || !mapRef.current || !mapReady) return;
    const map = mapRef.current;
    const setMarker = (key: "pickup" | "dropoff" | "driver", point: Coordinates | null, title: string, label: string) => {
      const current = markersRef.current[key];
      if (!point) { current?.setMap(null); markersRef.current[key] = undefined; return; }
      if (current) current.setPosition({ lat: point.latitude, lng: point.longitude });
      else {
        void loadGoogleMaps().then((maps) => {
          if (mapRef.current === map) markersRef.current[key] = new maps.Marker({ map, position: { lat: point.latitude, lng: point.longitude }, title, label });
        });
      }
    };
    setMarker("pickup", data.pickup, `الاستلام: ${data.pickupLabel}`, "م");
    setMarker("dropoff", data.dropoff, "عنوان التسليم", "ت");
    setMarker("driver", data.driverLocation, "موقع السائق", "س");
    if (data.route?.encodedPolyline && mapsRef.current) {
      const path = decodeEncodedPolyline(data.route.encodedPolyline);
      if (lineRef.current) lineRef.current.setPath(path);
      else lineRef.current = new mapsRef.current.Polyline({ map, path, strokeColor: "#f7941d", strokeOpacity: 0.9, strokeWeight: 5 });
    } else {
      lineRef.current?.setMap(null);
      lineRef.current = null;
    }
  }, [data, mapReady]);

  useEffect(() => {
    if (!dataLoaded || !allowDriverLocation) return;
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
      const channel = supabase.channel(`delivery-tracking:${orderId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "delivery_tracking", filter: `order_id=eq.${orderId}` }, (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as { latitude?: number; longitude?: number; created_at?: string };
          if (typeof row.latitude !== "number" || typeof row.longitude !== "number") return;
          const driverLocation = { latitude: row.latitude, longitude: row.longitude, updatedAt: row.created_at || new Date().toISOString() };
          setData((current) => current ? { ...current, driverLocation } : current);
          const origin = latestRouteRef.current.origin;
          if (origin && metersBetween(origin, driverLocation) >= 600 && Date.now() - latestRouteRef.current.time >= 60_000) {
            void refreshRoute().catch(() => undefined);
          }
        }).subscribe((status: "SUBSCRIBED" | "TIMED_OUT" | "CLOSED" | "CHANNEL_ERROR") => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setMessage((current) => current || "تعذر تفعيل تحديث الموقع المباشر.");
        });
      return () => { if (supabase) void supabase.removeChannel(channel); };
    } catch (error) {
      console.error("Could not subscribe to delivery tracking", error);
    }
  }, [allowDriverLocation, dataLoaded, orderId, refreshRoute]);

  const stopSharing = useCallback(() => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    setSharing(false);
  }, []);

  const startSharing = useCallback(() => {
    if (!navigator.geolocation) { setMessage("هذا المتصفح لا يدعم تحديد الموقع."); return; }
    if (!navigator.onLine) { setMessage("لا يوجد اتصال بالإنترنت. اتصل بالشبكة قبل مشاركة الموقع."); return; }
    setMessage("");
    setSharing(true);
    watchRef.current = navigator.geolocation.watchPosition(async (position) => {
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const now = Date.now();
      const last = latestSentRef.current;
      if (last.point && now - last.time < 15_000) return;
      if (last.point && now - last.time < 30_000 && metersBetween(last.point, point) < 75) return;
      latestSentRef.current = { time: now, point };
      setData((current) => current ? { ...current, driverLocation: { ...point, updatedAt: new Date(now).toISOString() } } : current);
      try {
        const response = await fetch(`/api/maps/orders/${encodeURIComponent(orderId)}/location`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude: point.latitude, longitude: point.longitude, heading: position.coords.heading, speed: position.coords.speed === null ? null : position.coords.speed * 3.6 }),
        });
        const result = await response.json() as MapError;
        if (!response.ok) { setMessage(result.error || "تعذر تحديث الموقع."); return; }
        const routeOrigin = latestRouteRef.current.origin;
        if (routeOrigin && metersBetween(routeOrigin, point) >= 600 && Date.now() - latestRouteRef.current.time >= 60_000) {
          try { await refreshRoute(); } catch (error) { setMessage(error instanceof Error ? error.message : "تعذر تحديث المسار."); }
        }
      } catch {
        setMessage("انقطع الاتصال أثناء تحديث الموقع. سيُعاد التحديث عند عودة الشبكة.");
      }
    }, (error) => { setMessage(geolocationError(error)); stopSharing(); }, { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 });
  }, [orderId, refreshRoute, stopSharing]);

  const locateDevice = useCallback(() => {
    if (!navigator.geolocation) { setMessage("هذا المتصفح لا يدعم تحديد الموقع."); return; }
    setLocating(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition((position) => {
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      const map = mapRef.current;
      const maps = mapsRef.current;
      if (map && maps) {
        map.setCenter(point);
        map.setZoom(15);
        const accuracyRadius = Math.max(25, Math.min(position.coords.accuracy || 50, 1_000));
        if (currentDeviceAccuracyCircleRef.current) {
          currentDeviceAccuracyCircleRef.current.setCenter(point);
          currentDeviceAccuracyCircleRef.current.setRadius(accuracyRadius);
        } else currentDeviceAccuracyCircleRef.current = new maps.Circle({ map, center: point, radius: accuracyRadius, strokeColor: "#4285f4", strokeOpacity: 0.24, strokeWeight: 1, fillColor: "#4285f4", fillOpacity: 0.12, clickable: false, zIndex: 10 });
        if (currentDeviceDotRef.current) currentDeviceDotRef.current.setCenter(point);
        else currentDeviceDotRef.current = new maps.Circle({ map, center: point, radius: 18, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 2, fillColor: "#4285f4", fillOpacity: 1, clickable: false, zIndex: 11 });
        setDeviceLocated(true);
      }
      setLocating(false);
    }, (error) => {
      setMessage(geolocationError(error));
      setLocating(false);
    }, { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 });
  }, []);

  const setMapStyle = useCallback((next: "roadmap" | "satellite") => {
    setMapType(next);
    mapRef.current?.setMapTypeId(next);
  }, []);

  const navigationTarget = data?.status === "ready" ? data.pickup : data?.dropoff;
  const navigationOrigin = data?.driverLocation;
  const googleMapsHref = navigationTarget
    ? `https://www.google.com/maps/dir/?api=1${navigationOrigin ? `&origin=${navigationOrigin.latitude},${navigationOrigin.longitude}` : ""}&destination=${navigationTarget.latitude},${navigationTarget.longitude}&travelmode=driving`
    : null;
  return <section className="grid gap-3">
    {loading ? <div className="grid h-72 place-items-center rounded-2xl border border-[var(--line)] bg-[var(--surface)] text-sm text-[var(--muted)]" role="status">جارٍ تحميل بيانات التوصيل والخريطة…</div> : null}
    {!loading ? <>
      <div className="flex flex-wrap items-center gap-2" aria-label="أدوات الخريطة">
        <button type="button" onClick={() => setMapStyle("roadmap")} aria-pressed={mapType === "roadmap"} disabled={!mapReady} className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-50 ${mapType === "roadmap" ? "border-[var(--brand-orange)] bg-orange-50 text-orange-900" : "border-[var(--line)] bg-white"}`}>الخريطة</button>
        <button type="button" onClick={() => setMapStyle("satellite")} aria-pressed={mapType === "satellite"} disabled={!mapReady} className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-50 ${mapType === "satellite" ? "border-[var(--brand-orange)] bg-orange-50 text-orange-900" : "border-[var(--line)] bg-white"}`}>القمر الصناعي</button>
        <button type="button" onClick={locateDevice} disabled={!mapReady || locating} className="min-h-10 rounded-xl bg-[var(--brand-orange)] px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{locating ? "جارٍ تحديد الموقع…" : "موقعي الآن"}</button>
      </div>
      <div ref={elementRef} className="h-[330px] w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] sm:h-[420px]" aria-label="خريطة مسار التوصيل" />
      {deviceLocated ? <p className="flex items-center gap-2 text-xs text-[var(--muted)]"><span className="inline-block h-3 w-3 rounded-full border-2 border-white bg-blue-500 shadow" aria-hidden="true"/>النقطة الزرقاء: موقع هذا الجهاز على هذه الخريطة فقط؛ لم تتم مشاركته.</p> : null}
    </> : null}
    {data?.route ? <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl bg-[var(--surface)] p-3 text-sm"><span><b>المسافة عبر الطريق:</b> {formatDistance(data.route.distanceMeters)}</span><span><b>وقت الوصول المتوقع:</b> {formatDuration(data.route.durationSeconds)}</span></div> : null}
    {googleMapsHref ? <a href={googleMapsHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-fit items-center rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold hover:border-[var(--brand-orange)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]">فتح الاتجاهات في خرائط Google إلى {data?.status === "ready" ? "المتجر" : "العميل"}</a> : null}
    {data?.pickupAddress ? <p className="text-xs text-[var(--muted)]">الاستلام: {data.pickupLabel} · {data.pickupAddress}</p> : null}
    {data?.dropoffAddress ? <p className="text-xs text-[var(--muted)]">التسليم: {data.dropoffAddress}</p> : null}
    {!online ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">لا يوجد اتصال بالإنترنت. ستظهر آخر بيانات محملة حتى عودة الشبكة.</p> : null}
    {message ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{message}</p> : null}
    {message && !loading ? <button type="button" onClick={() => { if (watchRef.current !== null) navigator.geolocation?.clearWatch(watchRef.current); watchRef.current = null; setSharing(false); setData(null); setMapReady(false); setMessage(""); setLoading(true); setAttempt((value) => value + 1); }} className="min-h-11 justify-self-start rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold">إعادة المحاولة</button> : null}
    {shareLocation ? <div className="flex flex-wrap gap-2"><button type="button" onClick={sharing ? stopSharing : startSharing} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">{sharing ? "إيقاف مشاركة موقعي" : "بدء مشاركة موقعي"}</button><span className="self-center text-xs text-[var(--muted)]">لا يبدأ إرسال الموقع إلا بعد الضغط والسماح من المتصفح.</span></div> : null}
  </section>;
}

export function CustomerDeliveryTracking({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  return <section className="mt-5 rounded-2xl border border-[var(--line)] p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold">تتبع التوصيل</h2><p className="mt-1 text-sm text-[var(--muted)]">يظهر موقع السائق المباشر بعد بدء التوصيل.</p></div><button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold">{open ? "إخفاء الخريطة" : "عرض الخريطة"}</button></div>
    {open ? <div className="mt-4"><OrderDeliveryMap orderId={orderId} allowDriverLocation /></div> : null}
  </section>;
}

