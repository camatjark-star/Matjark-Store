"use client";

import { useRef, useState } from "react";
import type { Coordinates, MapsPlaceSuggestion } from "@/lib/maps/contracts";

type PlaceResponse = { place?: { formattedAddress?: string; coordinates?: Coordinates; city?: string | null }; error?: string };
type SuggestionsResponse = { suggestions?: MapsPlaceSuggestion[]; error?: string };

export function AddressLocationFields() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<MapsPlaceSuggestion[]>([]);
  const [sessionToken, setSessionToken] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const line1Ref = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const latitudeRef = useRef<HTMLInputElement>(null);
  const longitudeRef = useRef<HTMLInputElement>(null);

  async function searchPlaces() {
    if (query.trim().length < 3) { setMessage("اكتب ثلاثة أحرف على الأقل للبحث عن العنوان."); return; }
    if (!navigator.onLine) { setMessage("لا يوجد اتصال بالإنترنت للبحث عن العناوين."); return; }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/maps/places/autocomplete", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: query.trim(), sessionToken }),
      });
      const data = await response.json() as SuggestionsResponse;
      if (!response.ok) throw new Error(data.error || "تعذر البحث عن العنوان.");
      setSuggestions(data.suggestions ?? []);
      if (!data.suggestions?.length) setMessage("لم نعثر على عنوان مطابق. يمكنك إدخال العنوان يدويًا.");
    } catch (error) {
      setSuggestions([]);
      setMessage(error instanceof Error ? error.message : "تعذر البحث عن العنوان. تحقق من الاتصال.");
    } finally { setBusy(false); }
  }

  async function selectPlace(placeId: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/maps/places/details", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, sessionToken }),
      });
      const data = await response.json() as PlaceResponse;
      if (!response.ok || !data.place?.formattedAddress || !data.place.coordinates) throw new Error(data.error || "تعذر تحميل تفاصيل العنوان.");
      if (line1Ref.current) line1Ref.current.value = data.place.formattedAddress;
      if (cityRef.current && data.place.city) cityRef.current.value = data.place.city;
      if (latitudeRef.current) latitudeRef.current.value = "";
      if (longitudeRef.current) longitudeRef.current.value = "";
      setQuery(data.place.formattedAddress);
      setSuggestions([]);
      setSessionToken(crypto.randomUUID());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر اختيار العنوان.");
    } finally { setBusy(false); }
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) { setMessage("هذا المتصفح لا يدعم تحديد الموقع."); return; }
    if (!navigator.onLine) { setMessage("لا يوجد اتصال بالإنترنت لتحويل الموقع إلى عنوان."); return; }
    setBusy(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        const response = await fetch("/api/maps/geocode", {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(coordinates),
        });
        const data = await response.json() as PlaceResponse;
        if (!response.ok || !data.place?.formattedAddress) throw new Error(data.error || "تعذر تحويل الموقع إلى عنوان.");
        if (line1Ref.current) line1Ref.current.value = data.place.formattedAddress;
        if (cityRef.current && data.place.city) cityRef.current.value = data.place.city;
        if (latitudeRef.current) latitudeRef.current.value = String(coordinates.latitude);
        if (longitudeRef.current) longitudeRef.current.value = String(coordinates.longitude);
        setQuery(data.place.formattedAddress);
        setSuggestions([]);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "تعذر تحويل الموقع إلى عنوان.");
      } finally { setBusy(false); }
    }, (error) => {
      const text = error.code === error.PERMISSION_DENIED
        ? "تم رفض صلاحية الموقع. اسمح للمتصفح بالموقع أو أدخل العنوان يدويًا."
        : error.code === error.TIMEOUT
          ? "استغرق تحديد الموقع وقتًا طويلًا. أعد المحاولة أو أدخل العنوان يدويًا."
          : "تعذر تحديد الموقع. أدخل العنوان يدويًا أو تحقق من خدمات الموقع.";
      setMessage(text);
      setBusy(false);
    }, { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 });
  }

  return <div className="grid gap-3">
    <label className="grid gap-1 text-sm font-bold">ابحث عن العنوان (اختياري)
      <input value={query} onChange={(event) => { setQuery(event.currentTarget.value); setSuggestions([]); setMessage(""); if (line1Ref.current) line1Ref.current.value = event.currentTarget.value; if (latitudeRef.current) latitudeRef.current.value = ""; if (longitudeRef.current) longitudeRef.current.value = ""; }} autoComplete="off" placeholder="اكتب اسم الشارع أو المكان" className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal" aria-label="البحث عن عنوان باستخدام Google Maps" />
    </label>
    <button type="button" onClick={() => void searchPlaces()} disabled={busy} className="min-h-11 justify-self-start rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold disabled:opacity-60">ابحث عن العنوان</button>
    {suggestions.length ? <ul className="overflow-hidden rounded-xl border border-[var(--line)]" aria-label="اقتراحات العنوان">
      {suggestions.map((suggestion) => <li key={suggestion.placeId}><button type="button" onClick={() => void selectPlace(suggestion.placeId)} className="min-h-11 w-full border-b border-[var(--line)] px-3 py-2 text-start text-sm last:border-0 hover:bg-[var(--surface)]">{suggestion.description}</button></li>)}
      <li className="bg-white px-3 py-2 text-end text-xs text-[#5e5e5e]"><span translate="no" className="whitespace-nowrap font-normal">Google Maps</span></li>
    </ul> : null}
    <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={useCurrentLocation} disabled={busy} className="min-h-11 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold disabled:opacity-60">{busy ? "جارٍ تحديد العنوان…" : "استخدم موقعي الحالي"}</button><span className="text-xs text-[var(--muted)]">يمكنك أيضًا إدخال العنوان والمدينة يدويًا.</span></div>
    <label className="grid gap-1 text-sm font-bold">المدينة<input ref={cityRef} name="city" required maxLength={100} placeholder="المدينة" onChange={() => { if (latitudeRef.current) latitudeRef.current.value = ""; if (longitudeRef.current) longitudeRef.current.value = ""; }} className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal" /></label>
    <label className="grid gap-1 text-sm font-bold">العنوان بالتفصيل<input ref={line1Ref} name="line1" required maxLength={200} placeholder="الشارع ورقم المبنى" onChange={() => { if (latitudeRef.current) latitudeRef.current.value = ""; if (longitudeRef.current) longitudeRef.current.value = ""; }} className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal" /></label>
    <input ref={latitudeRef} type="hidden" name="latitude" />
    <input ref={longitudeRef} type="hidden" name="longitude" />
    {message ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{message}</p> : null}
  </div>;
}

