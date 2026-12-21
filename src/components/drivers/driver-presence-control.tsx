"use client";

import { useEffect, useRef, useState } from "react";
import { setDriverPresence } from "@/app/actions";

type Position = { latitude: number; longitude: number };

export function DriverPresenceControl({ initialAvailable }: { initialAvailable: boolean }) {
  const [available, setAvailable] = useState(initialAvailable);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState("");
  const watchId = useRef<number | null>(null);
  const lastSent = useRef<{ at: number; point: Position } | null>(null);

  useEffect(() => () => { if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current); }, []);

  async function postLocation(point: Position) {
    const response = await fetch("/api/drivers/presence", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(point), cache: "no-store",
    });
    if (!response.ok) throw new Error("location");
    lastSent.current = { at: Date.now(), point };
  }

  function startWatch() {
    if (!navigator.geolocation || watchId.current !== null) return;
    watchId.current = navigator.geolocation.watchPosition((position) => {
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const previous = lastSent.current;
      const moved = !previous || Math.hypot((point.latitude - previous.point.latitude) * 111_000, (point.longitude - previous.point.longitude) * 85_000) > 80;
      if (moved || !previous || Date.now() - previous.at > 45_000) void postLocation(point).catch(() => setMessage("انقطع الاتصال؛ سنحاول تحديث الموقع عند عودته."));
    }, () => { setSharing(false); setMessage("تعذر الوصول إلى موقعك. تحقق من صلاحية الموقع وأعد المحاولة."); }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 });
  }

  function startSharing() {
    setMessage("");
    if (!navigator.geolocation) { setMessage("هذا المتصفح لا يدعم تحديد الموقع."); return; }
    navigator.geolocation.getCurrentPosition(async (position) => {
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      try {
        await postLocation(point);
        setAvailable(true); setSharing(true); startWatch(); setMessage("موقعك متاح لفريق التوصيل المصرح له فقط.");
      } catch { setMessage("تعذر تحديث موقعك بسبب الاتصال. حاول مرة أخرى."); }
    }, () => setMessage("رفض المتصفح صلاحية الموقع. اسمح بالموقع لبدء التوفر."), { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 });
  }

  async function stopAvailability() {
    if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current);
    watchId.current = null; setSharing(false); setMessage("");
    const data = new FormData(); data.set("available", "false");
    try { await setDriverPresence(data); setAvailable(false); setMessage("تم إيقاف التوفر وإخفاء موقعك."); }
    catch { setMessage("تعذر إيقاف التوفر. تحقق من الاتصال وأعد المحاولة."); }
  }

  return <section className="rounded-2xl border border-[var(--line)] bg-white p-4" aria-live="polite">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold">حالة التوفر</h2><p className="mt-1 text-sm text-[var(--muted)]">{available ? sharing ? "متاح — مشاركة الموقع مفعّلة بموافقتك." : "مسجل كمتاح؛ استأنف مشاركة الموقع لتظهر في قائمة السائقين." : "غير متاح لاستقبال طلبات التوصيل."}</p></div>
      {sharing ? <button type="button" onClick={() => void stopAvailability()} className="min-h-11 rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700">إيقاف التوفر</button> : <button type="button" onClick={startSharing} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">{available ? "استئناف مشاركة الموقع" : "بدء التوفر ومشاركة موقعي"}</button>}
    </div>{message ? <p className="mt-3 text-sm text-[var(--muted)]">{message}</p> : null}
  </section>;
}
