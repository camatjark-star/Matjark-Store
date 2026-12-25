"use client";

type GoogleLatLng = { lat: number; lng: number };
type GoogleMap = {
  fitBounds(bounds: GoogleBounds, padding?: number): void;
  setCenter(center: GoogleLatLng): void;
  setMapTypeId(typeId: string): void;
  setZoom(zoom: number): void;
};
type GoogleBounds = { extend(point: GoogleLatLng): void };
type GoogleMarker = { setPosition(point: GoogleLatLng): void; setMap(map: GoogleMap | null): void };
type GooglePolyline = { setMap(map: GoogleMap | null): void; setPath(path: GoogleLatLng[]): void };
type GoogleCircle = {
  setCenter(center: GoogleLatLng): void;
  setMap(map: GoogleMap | null): void;
  setRadius(radius: number): void;
};
type GoogleMapsLibrary = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap;
  Marker: new (options: Record<string, unknown>) => GoogleMarker;
  Polyline: new (options: Record<string, unknown>) => GooglePolyline;
  Circle: new (options: Record<string, unknown>) => GoogleCircle;
  LatLngBounds: new () => GoogleBounds;
};
type GoogleMapsNamespace = {
  maps?: { importLibrary(name: string): Promise<unknown> };
};

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
    __matjarkGoogleMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

let scriptPromise: Promise<void> | null = null;
const googleReadyCallback = "__matjarkGoogleMapsReady";

function googleMapsReady() {
  return typeof window.google?.maps?.importLibrary === "function";
}

export async function loadGoogleMaps(): Promise<GoogleMapsLibrary> {
  if (process.env.NEXT_PUBLIC_MAPS_PROVIDER?.trim().toLowerCase() !== "google") {
    throw new Error("مزود الخرائط غير مهيأ أو غير مدعوم.");
  }
  const key = process.env.NEXT_PUBLIC_MAPS_API_KEY?.trim();
  if (!key) throw new Error("خرائط Google غير مهيأة في إعدادات المتصفح.");
  if (!googleMapsReady() && !scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      let settled = false;
      const oldScript = document.querySelector<HTMLScriptElement>("script[data-matjark-google-maps]");
      // A script created by the previous loader may have no readiness callback.
      // Replace it so `loading=async` cannot leave the map waiting on its load event.
      oldScript?.remove();
      const script = document.createElement("script");
      const previousAuthFailure = window.gm_authFailure;
      const cleanup = () => {
        if (window.__matjarkGoogleMapsReady === onReady) delete window.__matjarkGoogleMapsReady;
        if (window.gm_authFailure === onAuthFailure) {
          if (previousAuthFailure) window.gm_authFailure = previousAuthFailure;
          else delete window.gm_authFailure;
        }
        script.removeEventListener("error", onError);
      };
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        script.remove();
        reject(error);
      };
      const onReady = () => {
        if (!googleMapsReady()) {
          fail(new Error("لم تجهز خدمة خرائط Google بعد التحميل. أعد المحاولة."));
          return;
        }
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onAuthFailure = () => {
        try { previousAuthFailure?.(); } finally {
          fail(new Error("رفضت Google Maps مفتاح المتصفح. تحقق من تفعيل Maps JavaScript API وقيود النطاق والفوترة."));
        }
      };
      const onError = () => fail(new Error("تعذر الاتصال بخدمة خرائط Google. تحقق من الإنترنت ثم أعد المحاولة."));

      window.__matjarkGoogleMapsReady = onReady;
      window.gm_authFailure = onAuthFailure;
      script.addEventListener("error", onError, { once: true });
      const url = new URL("https://maps.googleapis.com/maps/api/js");
      url.searchParams.set("key", key);
      url.searchParams.set("v", "weekly");
      url.searchParams.set("loading", "async");
      url.searchParams.set("callback", googleReadyCallback);
      script.src = url.toString();
      script.async = true;
      script.dataset.matjarkGoogleMaps = "true";
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      scriptPromise = null;
      throw error;
    });
  }
  if (!googleMapsReady()) await scriptPromise;
  if (!window.google?.maps?.importLibrary) throw new Error("لم تستجب خدمة خرائط Google. تحقق من تفعيل Maps JavaScript API.");
  const [maps, markers, core] = await Promise.all([
    window.google.maps.importLibrary("maps") as Promise<Pick<GoogleMapsLibrary, "Map" | "Polyline" | "Circle">>,
    window.google.maps.importLibrary("marker") as Promise<Pick<GoogleMapsLibrary, "Marker">>,
    window.google.maps.importLibrary("core") as Promise<Pick<GoogleMapsLibrary, "LatLngBounds">>,
  ]);
  return { ...maps, ...markers, ...core };
}

