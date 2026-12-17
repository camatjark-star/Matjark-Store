"use client";

import { useState } from "react";
import { createBanner } from "@/app/actions";
import { ImageUploadField } from "@/components/media/image-upload-field";

export function BannerForm() {
  const [pendingUploads, setPendingUploads] = useState(0);
  const onBusyChange = (busy: boolean) => setPendingUploads(current => Math.max(0, current + (busy ? 1 : -1)));

  return <form action={createBanner} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2">
    <h2 className="font-extrabold sm:col-span-2">إضافة بنر</h2>
    <input name="title" required maxLength={160} placeholder="عنوان البنر" className="rounded-xl border border-[var(--line)] px-3 py-3" />
    <input name="sort_order" type="number" defaultValue="0" placeholder="الترتيب" className="rounded-xl border border-[var(--line)] px-3 py-3" />
    <label className="grid gap-1 text-xs text-[var(--muted)]">مدة الشريحة بالثواني<input name="display_duration_seconds" type="number" min={3} max={30} defaultValue={6} required className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]" /></label>
    <div className="sm:col-span-2"><ImageUploadField name="image_desktop" label="صورة سطح المكتب" purpose="banner" required onBusyChange={onBusyChange} /></div>
    <div className="sm:col-span-2"><ImageUploadField name="image_mobile" label="صورة الهاتف (اختياري)" purpose="banner" onBusyChange={onBusyChange} /></div>
    <input name="target_url" placeholder="رابط داخلي مثل /products" className="rounded-xl border border-[var(--line)] px-3 py-3" />
    <label className="grid gap-1 text-xs text-[var(--muted)]">بداية العرض<input name="starts_at" type="datetime-local" className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]" /></label>
    <label className="grid gap-1 text-xs text-[var(--muted)]">نهاية العرض<input name="ends_at" type="datetime-local" className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]" /></label>
    <button disabled={pendingUploads > 0} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:cursor-wait disabled:opacity-60 sm:col-span-2">{pendingUploads > 0 ? "جارٍ رفع الصور…" : "رفع ونشر البنر"}</button>
  </form>;
}
