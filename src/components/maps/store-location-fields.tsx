"use client";

import { useState } from "react";

export function StoreLocationFields({ latitude, longitude }: { latitude: number | null; longitude: number | null }) {
  const [lat, setLat] = useState(latitude === null ? "" : String(latitude));
  const [lng, setLng] = useState(longitude === null ? "" : String(longitude));
  const [message, setMessage] = useState("");

  function useCurrentLocation() {
    if (!navigator.geolocation) { setMessage("هذا المتصفح لا يدعم تحديد الموقع."); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      setLat(position.coords.latitude.toFixed(7));
      setLng(position.coords.longitude.toFixed(7));
      setMessage("تم تحديد إحداثيات المتجر من الجهاز. اضغط حفظ التعديلات لتثبيتها.");
    }, (error) => {
      setMessage(error.code === error.PERMISSION_DENIED
        ? "تم رفض صلاحية الموقع. اسمح للمتصفح بالموقع أو أدخل الإحداثيات يدويًا."
        : "تعذر تحديد الموقع. أعد المحاولة أو أدخل الإحداثيات يدويًا.");
    }, { enableHighAccuracy: true, maximumAge: 15_000, timeout: 15_000 });
  }

  const complete = lat.trim() !== "" && lng.trim() !== "";
  return <fieldset className="grid gap-3 rounded-xl border border-[var(--line)] p-3 sm:col-span-2">
    <legend className="px-1 text-sm font-bold">موقع الاستلام على الخريطة (اختياري)</legend>
    <p className="text-xs leading-6 text-[var(--muted)]">استخدم موقع الجهاز إذا كنت داخل المتجر، أو أدخل إحداثيات موقع الاستلام المعتمدة. يمكن أيضًا تحديد الموقع تقريبيًا من عنوان المتجر.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-xs font-bold">خط العرض
        <input name="latitude" type="number" inputMode="decimal" step="any" min="-90" max="90" value={lat} onChange={(event) => setLat(event.currentTarget.value)} className="min-h-11 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-3 text-sm font-normal" />
      </label>
      <label className="grid gap-1 text-xs font-bold">خط الطول
        <input name="longitude" type="number" inputMode="decimal" step="any" min="-180" max="180" value={lng} onChange={(event) => setLng(event.currentTarget.value)} className="min-h-11 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-3 text-sm font-normal" />
      </label>
    </div>
    <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={useCurrentLocation} className="min-h-11 rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-bold">استخدم موقعي الحالي</button>{complete ? <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`} target="_blank" rel="noreferrer" className="text-sm font-bold text-[var(--brand-orange)]">معاينة الموقع في Google Maps</a> : null}</div>
    {message ? <p role="status" className="text-sm text-[var(--muted)]">{message}</p> : null}
  </fieldset>;
}

