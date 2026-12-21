"use client";

type GoogleLatLng = { lat: number; lng: number };
type GoogleMap = {
  fitBounds(bounds: GoogleBounds, padding?: number): void;
  setCenter(center: GoogleLatLng): void;
  setZoom(zoom: number): void;
};
type GoogleBounds = { extend(point: GoogleLatLng): void };
type GoogleMarker = { setPosition(point: GoogleLatLng): void; setMap(map: GoogleMap | null): void };
type GooglePolyline = { setMap(map: GoogleMap | null): void; setPath(path: GoogleLatLng[]): void };
type GoogleMapsLibrary = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap;
  Marker: new (options: Record<string, unknown>) => GoogleMarker;
  Polyline: new (options: Record<string, unknown>) => GooglePolyline;
  LatLngBounds: new () => GoogleBounds;
};
type GoogleMapsNamespace = {
  maps: { importLibrary(name: string): Promise<unknown> };
};

declare global {
  interface Window { google?: GoogleMapsNamespace }
}

let scriptPromise: Promise<void> | null = null;

export async function loadGoogleMaps(): Promise<GoogleMapsLibrary> {
  if (process.env.NEXT_PUBLIC_MAPS_PROVIDER?.trim().toLowerCase() !== "google") {
    throw new Error("مزود الخرائط غير مهيأ أو غير مدعوم.");
  }
  const key = process.env.NEXT_PUBLIC_MAPS_API_KEY?.trim();
  if (!key) throw new Error("خرائط Google غير مهيأة في إعدادات المتصفح.");
  if (!window.google?.maps?.importLibrary) {
    if (!scriptPromise) {
      scriptPromise = new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>("script[data-matjark-google-maps]");
        const script = existing ?? document.createElement("script");
        const finish = () => resolve();
        const fail = () => {
          script.remove();
          reject(new Error("تعذر تحميل خدمة خرائط Google. تحقق من الاتصال وإعداد المفتاح."));
        };
        if (window.google?.maps?.importLibrary) { resolve(); return; }
        script.addEventListener("load", finish, { once: true });
        script.addEventListener("error", fail, { once: true });
        if (!existing) {
          const url = new URL("https://maps.googleapis.com/maps/api/js");
          url.searchParams.set("key", key);
          url.searchParams.set("v", "weekly");
          url.searchParams.set("loading", "async");
          script.src = url.toString();
          script.async = true;
          script.dataset.matjarkGoogleMaps = "true";
          document.head.appendChild(script);
        } else if (window.google?.maps?.importLibrary) {
          resolve();
        }
      }).catch((error: unknown) => {
        scriptPromise = null;
        throw error;
      });
    }
    await scriptPromise;
  }
  if (!window.google?.maps?.importLibrary) throw new Error("لم تستجب خدمة خرائط Google. تحقق من تفعيل Maps JavaScript API.");
  return await window.google.maps.importLibrary("maps") as GoogleMapsLibrary;
}

