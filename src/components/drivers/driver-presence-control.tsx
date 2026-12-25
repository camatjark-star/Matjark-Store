"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Position = { latitude: number; longitude: number };
type LocationState = "offline" | "live" | "stale" | "disconnected";

const WORK_PREFERENCE_KEY = "matjark-driver-work-mode";
const timeFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });

export function DriverPresenceControl({
  driverId,
  initialAvailable,
  initialLocationUpdatedAt,
  activeOrderCount = 0,
  activeDeliveryCount = 0,
}: {
  driverId: string;
  initialAvailable: boolean;
  initialLocationUpdatedAt: string | null;
  activeOrderCount?: number;
  activeDeliveryCount?: number;
}) {
  const router = useRouter();
  const workPreferenceKey = `${WORK_PREFERENCE_KEY}:${driverId}`;
  const [available, setAvailable] = useState(initialAvailable);
  const [sharing, setSharing] = useState(false);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(false);
  const [locationState, setLocationState] = useState<LocationState>(initialAvailable ? "stale" : "offline");
  const [lastUpdated, setLastUpdated] = useState(initialLocationUpdatedAt);
  const [message, setMessage] = useState("");
  const watchId = useRef<number | null>(null);
  const lastSent = useRef<{ at: number; point: Position } | null>(null);
  const requestGeneration = useRef(0);
  const operationInFlight = useRef(false);
  const locationRequest = useRef<Promise<void> | null>(null);

  const postPresence = useCallback(async (point: Position | null, workAvailable: boolean) => {
    const task = (async () => {
      const response = await fetch("/api/drivers/presence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(point ? { ...point, available: workAvailable } : { available: workAvailable }),
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error || "تعذر تحديث حالة التوفر.");
      if (point) {
        const now = Date.now();
        lastSent.current = { at: now, point };
        setLastUpdated(new Date(now).toISOString());
        setLocationState("live");
      }
    })();
    if (point) locationRequest.current = task;
    try { await task; }
    finally { if (locationRequest.current === task) locationRequest.current = null; }
  }, []);

  const startWatch = useCallback(() => {
    if (!navigator.geolocation || watchId.current !== null) return;
    const generation = requestGeneration.current;
    watchId.current = navigator.geolocation.watchPosition((position) => {
      if (generation !== requestGeneration.current) return;
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const previous = lastSent.current;
      const moved = !previous || Math.hypot((point.latitude - previous.point.latitude) * 111_000, (point.longitude - previous.point.longitude) * 85_000) >= 75;
      if (!previous || (moved && Date.now() - previous.at >= 15_000) || Date.now() - previous.at >= 45_000) {
        void postPresence(point, true).then(() => setMessage("")).catch((error: unknown) => {
          setLocationState(navigator.onLine ? "stale" : "disconnected");
          setMessage(error instanceof Error ? error.message : "تعذر تحديث الموقع. سيحاول التطبيق مجددًا عند عودة الاتصال.");
        });
      }
    }, () => {
      if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current);
      watchId.current = null;
      setSharing(false);
      setLocationState("stale");
      setMessage("تعذر الوصول إلى موقعك. تحقق من صلاحية الموقع وأعد المحاولة.");
    }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 });
  }, [postPresence]);

  const requestLocation = useCallback(async () => {
    if (!navigator.geolocation) throw new Error("هذا المتصفح لا يدعم تحديد الموقع.");
    const point = await new Promise<Position>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
        (error) => reject(new Error(error.code === error.PERMISSION_DENIED
          ? "رفض المتصفح صلاحية الموقع. اسمح بالموقع من إعدادات المتصفح ثم أعد المحاولة."
          : "تعذر تحديد موقعك الآن. تحقق من GPS والاتصال ثم أعد المحاولة.")),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
      );
    });
    return point;
  }, []);

  const startSharing = useCallback(async (automatic = false) => {
    if (operationInFlight.current) return;
    setMessage("");
    if (!navigator.onLine) {
      setLocationState("disconnected");
      setMessage("لا يوجد اتصال بالإنترنت. سيبقى وضع العمل محفوظًا، لكن لا يمكن استقبال عروض جديدة بموقع قديم.");
      return;
    }
    operationInFlight.current = true;
    setPending(true);
    try {
      const point = await requestLocation();
      await postPresence(point, true);
      setAvailable(true);
      setSharing(true);
      try { localStorage.setItem(workPreferenceKey, "enabled"); } catch { /* Work state remains stored on the server. */ }
      startWatch();
      setMessage(automatic ? "عاد تحديث الموقع بعد فتح البوابة." : "أنت متاح لاستقبال الطلبات. يستمر تحديث الموقع أثناء التنقل داخل البوابة.");
      if (!automatic) router.refresh();
    } catch (error) {
      setLocationState(navigator.onLine ? "stale" : "disconnected");
      setMessage(error instanceof Error ? error.message : "تعذر بدء مشاركة الموقع.");
    } finally {
      operationInFlight.current = false;
      setPending(false);
    }
  }, [postPresence, requestLocation, router, startWatch, workPreferenceKey]);

  const stopAvailability = useCallback(async () => {
    if (operationInFlight.current) return;
    operationInFlight.current = true;
    setPending(true);
    requestGeneration.current += 1;
    if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
    setMessage("");
    try {
      await locationRequest.current?.catch(() => undefined);
      await postPresence(null, false);
      try { localStorage.removeItem(workPreferenceKey); } catch { /* Server state is authoritative. */ }
      setAvailable(false);
      setLocationState("offline");
      setLastUpdated(null);
      lastSent.current = null;
      setMessage(activeOrderCount > 0
        ? "تم إيقاف استقبال الطلبات الجديدة. تبقى الطلبات المسندة إليك في حسابك لإكمالها."
        : "تم إيقاف التوفر وإخفاء موقعك عن قائمة السائقين المتاحين.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إيقاف التوفر. تحقق من الاتصال ثم أعد المحاولة.");
      let shouldResume = false;
      try { shouldResume = localStorage.getItem(workPreferenceKey) === "enabled"; } catch { /* No local preference is available. */ }
      if (navigator.onLine && shouldResume) startWatch();
    } finally {
      operationInFlight.current = false;
      setPending(false);
    }
  }, [activeOrderCount, postPresence, router, startWatch, workPreferenceKey]);

  useEffect(() => {
    if (!sharing) return;
    const interval = window.setInterval(() => {
      if (!navigator.onLine) { setLocationState("disconnected"); return; }
      if (lastSent.current && Date.now() - lastSent.current.at > 120_000) setLocationState("stale");
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [sharing]);

  useEffect(() => {
    const updateConnection = () => {
      const connected = navigator.onLine;
      setOnline(connected);
      if (!connected) setLocationState("disconnected");
      else if (available && sharing) void startSharing(true);
    };
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, [available, sharing, startSharing]);

  useEffect(() => {
    let shouldResume = false;
    try { shouldResume = localStorage.getItem(workPreferenceKey) === "enabled"; } catch { /* No local preference is available. */ }
    if ((!initialAvailable && activeDeliveryCount === 0) || !shouldResume || !navigator.onLine) return;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) void startSharing(true); });
    return () => {
      cancelled = true;
      if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current);
      watchId.current = null;
    };
    // The portal layout keeps this component mounted while its internal routes change.
  }, [activeDeliveryCount, initialAvailable, startSharing, workPreferenceKey]);

  const statusText = !online || locationState === "disconnected"
    ? "الاتصال منقطع — آخر موقع معروف فقط"
    : activeDeliveryCount > 0
      ? sharing ? "أنت في توصيل نشط. يستمر GPS حتى إتمامه، ولا تستقبل عروضًا أخرى في الوقت نفسه." : "لديك توصيل نشط لكن GPS غير مباشر. أعد مشاركة الموقع لاستمرار التتبع."
    : sharing && locationState === "live"
      ? "GPS مباشر — جاهز لاستقبال العروض المناسبة"
      : available
        ? "وضع العمل محفوظ، لكن الموقع يحتاج تحديثًا قبل استقبال عرض جديد"
        : "غير متاح لاستقبال طلبات التوصيل";

  return <section id="driver-presence" className="rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5" aria-live="polite">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-extrabold">حالة التوفر والموقع</h2>
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${activeDeliveryCount > 0 ? "bg-blue-50 text-blue-800" : sharing && online ? "bg-emerald-50 text-emerald-800" : available ? "bg-amber-50 text-amber-900" : "bg-[var(--surface)] text-[var(--muted)]"}`}>
            {activeDeliveryCount > 0 ? "مشغول بتوصيل" : sharing && online ? "متاح ومباشر" : available ? "متاح — GPS غير مباشر" : "غير متاح"}
          </span>
        </div>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{statusText}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {lastUpdated ? `آخر تحديث للموقع: ${timeFormatter.format(new Date(lastUpdated))}` : "لم يُحدّث الموقع بعد"}
          {activeOrderCount ? ` · لديك ${activeOrderCount} طلب نشط؛ لن يُلغى عند إيقاف استقبال الطلبات.` : ""}
        </p>
      </div>
      {(sharing || available) && activeDeliveryCount === 0 ? <button type="button" disabled={pending} onClick={() => void stopAvailability()} className="min-h-11 touch-manipulation rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 disabled:opacity-60">{pending ? "جارٍ الإيقاف…" : "إنهاء العمل"}</button>
        : activeDeliveryCount > 0 && sharing ? <span className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-900">أكمل التوصيل لإيقاف GPS</span>
        : <button type="button" disabled={pending} onClick={() => void startSharing()} className="min-h-11 touch-manipulation rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2 disabled:opacity-60">{pending ? "جارٍ تحديد الموقع…" : available ? "استئناف الموقع" : "بدء العمل ومشاركة الموقع"}</button>}
    </div>
    {message ? <p role="status" className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-sm leading-6">{message}</p> : null}
    {available && !online ? <p className="mt-2 text-xs text-[var(--muted)]">لا يعتبر الموقع القديم مباشرًا. ستُحدّث حالته عند عودة الاتصال وفتح التطبيق.</p> : null}
    <p className="mt-2 text-xs leading-5 text-[var(--muted)]">قد يوقف المتصفح تحديث GPS عند قفل الشاشة أو إغلاق التطبيق؛ افتح البوابة مجددًا لاستئناف الموقع. لا نعرض الموقع القديم على أنه مباشر.</p>
  </section>;
}
