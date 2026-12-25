"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { loadGoogleMaps } from "@/lib/maps/google-js-loader";
import { OrderDeliveryMap } from "@/components/maps/delivery-tracking-map";
import type { Coordinates } from "@/lib/maps/contracts";

type LoadedMaps = Awaited<ReturnType<typeof loadGoogleMaps>>;
const timeFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });

export function DriverDashboardMap({
  driverId,
  orderId,
  orderNumber,
  initialLocation,
  lastSeenAt,
  defaultOpen = false,
}: {
  driverId: string;
  orderId: string | null;
  orderNumber: string | null;
  initialLocation: Coordinates | null;
  lastSeenAt: string | null;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return <div className="mt-4">
    {orderId ? <p className="mb-2 text-sm font-bold">{orderNumber ? `المسار المرتبط بطلب ${orderNumber}` : "مسار توصيلك النشط"}</p> : null}
    <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2">
      {open ? "إخفاء الخريطة" : orderId ? "عرض مسار التوصيل" : "عرض مناطق الطلب وموقعي"}
    </button>
    {open ? orderId
      ? <div className="mt-3"><OrderDeliveryMap orderId={orderId} allowDriverLocation={false}/></div>
      : <DriverSelfLocationMap driverId={driverId} initialLocation={initialLocation} lastSeenAt={lastSeenAt}/>
      : null}
  </div>;
}

type DemandArea = { center_latitude: number; center_longitude: number; intensity: number };

function isDemandArea(value: unknown): value is DemandArea {
  if (!value || typeof value !== "object") return false;
  const area = value as Record<string, unknown>;
  return typeof area.center_latitude === "number"
    && area.center_latitude >= -90 && area.center_latitude <= 90
    && typeof area.center_longitude === "number"
    && area.center_longitude >= -180 && area.center_longitude <= 180
    && typeof area.intensity === "number" && Number.isInteger(area.intensity)
    && area.intensity >= 1 && area.intensity <= 4;
}

function DriverSelfLocationMap({ driverId, initialLocation, lastSeenAt }: { driverId: string; initialLocation: Coordinates | null; lastSeenAt: string | null }) {
  const initialLatitude = initialLocation?.latitude ?? null;
  const initialLongitude = initialLocation?.longitude ?? null;
  const elementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<InstanceType<LoadedMaps["Map"]> | null>(null);
  const mapsRef = useRef<LoadedMaps | null>(null);
  const circlesRef = useRef<Array<InstanceType<LoadedMaps["Circle"]>>>([]);
  const driverAccuracyCircleRef = useRef<InstanceType<LoadedMaps["Circle"]> | null>(null);
  const driverDotRef = useRef<InstanceType<LoadedMaps["Circle"]> | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(lastSeenAt);
  const [message, setMessage] = useState("");
  const [mapError, setMapError] = useState("");
  const [mapLoading, setMapLoading] = useState(true);
  const [mapType, setMapType] = useState<"roadmap" | "satellite">("roadmap");
  const [locating, setLocating] = useState(false);
  const [deviceLocated, setDeviceLocated] = useState(false);
  const [demandAreas, setDemandAreas] = useState<DemandArea[]>([]);
  const [demandLoading, setDemandLoading] = useState(false);
  const [demandError, setDemandError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [locationFresh, setLocationFresh] = useState(false);
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    let active = true;
    setMapLoading(true);
    setMapError("");
    setMapReady(false);
    mapRef.current = null;
    mapsRef.current = null;
    let map: InstanceType<LoadedMaps["Map"]> | null = null;
    let supabase: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    void loadGoogleMaps().then((maps) => {
      if (!active) return;
      const point = initialLatitude !== null && initialLongitude !== null ? { lat: initialLatitude, lng: initialLongitude } : { lat: 30.0444, lng: 31.2357 };
      map = new maps.Map(element, { center: point, zoom: initialLatitude !== null && initialLongitude !== null ? 14 : 6, mapTypeId: "roadmap", mapTypeControl: false, streetViewControl: false, fullscreenControl: true, gestureHandling: "greedy" });
      setMapType("roadmap");
      mapRef.current = map;
      mapsRef.current = maps;
      if (initialLatitude !== null && initialLongitude !== null) {
        driverAccuracyCircleRef.current = new maps.Circle({ map, center: point, radius: 90, strokeColor: "#4285f4", strokeOpacity: 0.24, strokeWeight: 1, fillColor: "#4285f4", fillOpacity: 0.12, clickable: false, zIndex: 3 });
        driverDotRef.current = new maps.Circle({ map, center: point, radius: 18, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 2, fillColor: "#4285f4", fillOpacity: 1, clickable: false, zIndex: 4 });
      }
      const initialAge = lastSeenAt ? Date.now() - new Date(lastSeenAt).getTime() : Number.POSITIVE_INFINITY;
      setLocationFresh(initialAge >= 0 && initialAge < 120_000);
      setMapLoading(false);
      setMapReady(true);
      supabase = createClient();
      channel = supabase.channel(`driver-home-location:${driverId}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "driver_profiles", filter: `user_id=eq.${driverId}` }, (payload) => {
          const row = payload.new as { last_latitude?: number | null; last_longitude?: number | null; last_seen_at?: string | null };
          if (typeof row.last_latitude !== "number" || typeof row.last_longitude !== "number") return;
          const next = { latitude: row.last_latitude, longitude: row.last_longitude };
          setUpdatedAt(row.last_seen_at || null);
          const age = row.last_seen_at ? Date.now() - new Date(row.last_seen_at).getTime() : Number.POSITIVE_INFINITY;
          setLocationFresh(age >= 0 && age < 120_000);
          const position = { lat: next.latitude, lng: next.longitude };
          if (driverAccuracyCircleRef.current) driverAccuracyCircleRef.current.setCenter(position);
          else driverAccuracyCircleRef.current = new maps.Circle({ map, center: position, radius: 90, strokeColor: "#4285f4", strokeOpacity: 0.24, strokeWeight: 1, fillColor: "#4285f4", fillOpacity: 0.12, clickable: false, zIndex: 3 });
          if (driverDotRef.current) driverDotRef.current.setCenter(position);
          else driverDotRef.current = new maps.Circle({ map, center: position, radius: 18, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 2, fillColor: "#4285f4", fillOpacity: 1, clickable: false, zIndex: 4 });
          map?.setCenter(position);
        }).subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setMessage("توقف التحديث المباشر؛ أعد فتح الخريطة عند استقرار الاتصال.");
        });
    }).catch((error: unknown) => {
      if (!active) return;
      setMapLoading(false);
      setMapError(error instanceof Error ? error.message : "تعذر تحميل الخريطة. تحقق من اتصال الإنترنت وإعداد Google Maps.");
    });
    return () => {
      active = false;
      if (channel && supabase) void supabase.removeChannel(channel);
      driverAccuracyCircleRef.current?.setMap(null);
      driverDotRef.current?.setMap(null);
      driverAccuracyCircleRef.current = null;
      driverDotRef.current = null;
      circlesRef.current.forEach((circle) => circle.setMap(null));
      circlesRef.current = [];
      map = null;
      mapRef.current = null;
      mapsRef.current = null;
    };
  }, [attempt, driverId, initialLatitude, initialLongitude, lastSeenAt]);

  useEffect(() => {
    if (!mapReady) return;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      setDemandLoading(true);
      try {
        const response = await fetch("/api/drivers/demand-areas", { credentials: "same-origin", cache: "no-store" });
        const result = await response.json() as { areas?: unknown; error?: string };
        if (!response.ok) throw new Error(result.error || "تعذر تحميل مناطق الطلب.");
        if (!active) return;
        const next = Array.isArray(result.areas) ? result.areas.filter(isDemandArea) : [];
        setDemandAreas(next);
        setDemandError("");
      } catch (error) {
        if (!active) return;
        setDemandError(error instanceof Error ? error.message : "تعذر تحديث مناطق الطلب الآن.");
      } finally {
        pending = false;
        if (active) setDemandLoading(false);
      }
    };
    void refresh();
    const interval = window.setInterval(() => { void refresh(); }, 90_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsRef.current;
    circlesRef.current.forEach((circle) => circle.setMap(null));
    circlesRef.current = [];
    if (!mapReady || !map || !maps) return;
    const opacities = [0.12, 0.19, 0.27, 0.36];
    circlesRef.current = demandAreas.map((area) => new maps.Circle({
      map,
      center: { lat: area.center_latitude, lng: area.center_longitude },
      radius: 5_500,
      strokeColor: "#f7941d",
      strokeOpacity: 0.72,
      strokeWeight: 2,
      fillColor: "#f7941d",
      fillOpacity: opacities[area.intensity - 1],
      clickable: false,
      zIndex: 1,
    }));
    if (!initialLocation && demandAreas.length > 0) {
      map.setCenter({ lat: demandAreas[0].center_latitude, lng: demandAreas[0].center_longitude });
      map.setZoom(10);
    }
  }, [demandAreas, initialLocation, mapReady]);

  const locateDevice = () => {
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
        if (driverAccuracyCircleRef.current) {
          driverAccuracyCircleRef.current.setCenter(point);
          driverAccuracyCircleRef.current.setRadius(accuracyRadius);
        } else driverAccuracyCircleRef.current = new maps.Circle({ map, center: point, radius: accuracyRadius, strokeColor: "#4285f4", strokeOpacity: 0.24, strokeWeight: 1, fillColor: "#4285f4", fillOpacity: 0.12, clickable: false, zIndex: 3 });
        if (driverDotRef.current) driverDotRef.current.setCenter(point);
        else driverDotRef.current = new maps.Circle({ map, center: point, radius: 18, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 2, fillColor: "#4285f4", fillOpacity: 1, clickable: false, zIndex: 4 });
        setDeviceLocated(true);
      }
      setLocating(false);
    }, (error) => {
      const text = error.code === error.PERMISSION_DENIED ? "تم رفض صلاحية الموقع. اسمح للمتصفح بتحديد موقع الجهاز ثم أعد المحاولة."
        : error.code === error.POSITION_UNAVAILABLE ? "تعذر تحديد موقع الجهاز الآن. تحقق من تشغيل خدمات الموقع."
          : error.code === error.TIMEOUT ? "استغرق تحديد الموقع وقتًا طويلًا. أعد المحاولة."
            : "تعذر تحديد موقع الجهاز.";
      setMessage(text);
      setLocating(false);
    }, { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 });
  };

  const setMapStyle = (next: "roadmap" | "satellite") => {
    setMapType(next);
    mapRef.current?.setMapTypeId(next);
  };

  useEffect(() => {
    if (!locationFresh || !updatedAt) return;
    const interval = window.setInterval(() => {
      if (Date.now() - new Date(updatedAt).getTime() >= 120_000) setLocationFresh(false);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [locationFresh, updatedAt]);

  return <div className="mt-3 grid gap-2">
    <div className="flex flex-wrap items-center gap-2" aria-label="أدوات الخريطة">
      <button type="button" onClick={() => setMapStyle("roadmap")} aria-pressed={mapType === "roadmap"} disabled={!mapReady} className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-50 ${mapType === "roadmap" ? "border-[var(--brand-orange)] bg-orange-50 text-orange-900" : "border-[var(--line)] bg-white"}`}>الخريطة</button>
      <button type="button" onClick={() => setMapStyle("satellite")} aria-pressed={mapType === "satellite"} disabled={!mapReady} className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-50 ${mapType === "satellite" ? "border-[var(--brand-orange)] bg-orange-50 text-orange-900" : "border-[var(--line)] bg-white"}`}>القمر الصناعي</button>
      <button type="button" onClick={locateDevice} disabled={!mapReady || locating} className="min-h-10 rounded-xl bg-[var(--brand-orange)] px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{locating ? "جارٍ تحديد الموقع…" : "موقعي الآن"}</button>
    </div>
    <div className="relative h-64 w-full overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] sm:h-80" role="region" aria-label="خريطة موقع السائق">
      <div ref={elementRef} className="h-full w-full" />
      {mapLoading && !mapError ? <div role="status" className="absolute inset-0 grid place-items-center bg-[var(--surface)] p-4 text-center text-sm text-[var(--muted)]">جارٍ تحميل الخريطة…</div> : null}
      {mapError ? <div role="alert" className="absolute inset-0 grid content-center justify-items-center gap-3 bg-[var(--surface)] p-5 text-center"><p className="max-w-md text-sm leading-6 text-[var(--muted)]">{mapError}</p><button type="button" onClick={() => setAttempt((value) => value + 1)} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">إعادة تحميل الخريطة</button></div> : null}
    </div>
    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]"><span className="inline-block h-4 w-4 rounded-full border-2 border-orange-500 bg-orange-400/30" aria-hidden="true"/><span>مناطق الطلبات النشطة — النطاق تقريبي ولا يعرض مواقع العملاء</span>{demandLoading ? <span role="status">جارٍ تحديث المناطق…</span> : <span>{demandAreas.length} منطقة نشطة</span>}</div>
    {initialLocation || deviceLocated ? <p className="flex items-center gap-2 text-xs text-[var(--muted)]"><span className="inline-block h-3 w-3 rounded-full border-2 border-white bg-blue-500 shadow" aria-hidden="true"/>{deviceLocated ? "النقطة الزرقاء: موقع هذا الجهاز على هذه الخريطة فقط؛ لم تتم مشاركته." : "النقطة الزرقاء: آخر موقع محفوظ للسائق."}</p> : null}
    {demandError ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{demandError}</p> : null}
    <p className="text-xs text-[var(--muted)]">{deviceLocated ? "الموقع الحالي لهذا الجهاز على هذه الخريطة فقط" : locationFresh ? "آخر موقع محفوظ حديث" : "آخر موقع محفوظ؛ لا يظهر كموقع مباشر"}{!deviceLocated && updatedAt ? ` · ${timeFormatter.format(new Date(updatedAt))}` : ""}</p>
    {message ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm">{message}</p> : null}
  </div>;
}

export function DriverDashboardRealtimeRefresh({ driverId }: { driverId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`driver-dashboard:${driverId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "driver_delivery_offers", filter: `driver_id=eq.${driverId}` }, () => router.refresh())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `driver_id=eq.${driverId}` }, () => router.refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${driverId}` }, () => router.refresh())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [driverId, router]);
  return null;
}
