"use client";

import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps } from "@/lib/maps/google-js-loader";

export type ActiveDriverMapPoint = { id: string; name: string; latitude: number; longitude: number; seenAt: string };

export function ActiveDriversMap({ drivers }: { drivers: ActiveDriverMapPoint[] }) {
  const element = useRef<HTMLDivElement | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!element.current || drivers.length === 0) return;
    let cancelled = false;
    let map: InstanceType<Awaited<ReturnType<typeof loadGoogleMaps>>["Map"]> | null = null;
    let markers: Array<InstanceType<Awaited<ReturnType<typeof loadGoogleMaps>>["Marker"]>> = [];
    void loadGoogleMaps().then((maps) => {
      if (cancelled || !element.current) return;
      const center = { lat: drivers[0].latitude, lng: drivers[0].longitude };
      map = new maps.Map(element.current, { center, zoom: 11, mapTypeControl: false, streetViewControl: false, fullscreenControl: true });
      const bounds = new maps.LatLngBounds();
      markers = drivers.map((driver) => {
        const position = { lat: driver.latitude, lng: driver.longitude };
        bounds.extend(position);
        return new maps.Marker({ map, position, title: `${driver.name} · ${new Date(driver.seenAt).toLocaleTimeString("ar-EG")}` });
      });
      if (drivers.length > 1) map.fitBounds(bounds);
    }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "تعذر تحميل خريطة السائقين. تحقق من إعدادات Google Maps والاتصال."));
    return () => { cancelled = true; markers.forEach((marker) => marker.setMap(null)); map = null; };
  }, [drivers]);
  if (drivers.length === 0) return <p className="rounded-xl bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">لا توجد مواقع سائقين نشطة حاليًا.</p>;
  return <div><div ref={element} className="h-80 w-full rounded-xl bg-[var(--surface)]" role="region" aria-label="خريطة السائقين المتاحين" />{message ? <p role="status" className="mt-2 text-sm text-[var(--muted)]">{message}</p> : null}</div>;
}
