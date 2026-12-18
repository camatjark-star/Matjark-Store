"use client";

import Image from "next/image";
import { useState } from "react";
import { reorderBanners, updateBanner, updateBannerStatus } from "@/app/actions";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { BannerSubmitButton } from "@/components/admin/banner-submit-button";
import { BannerTimezoneOffsetField, captureBannerTimezoneOffset } from "@/components/admin/banner-timezone-offset-field";
import { localized, safeRemoteImage, type Banner } from "@/lib/marketplace";
import { formatBannerDateTime } from "@/lib/banner-datetime";

type ManagedBanner = Banner & { sort_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null };

export function BannerManagementList({ banners, initialEditingId }: { banners: ManagedBanner[]; initialEditingId?: string }) {
  const [order, setOrder] = useState(() => banners.map(banner => banner.id));
  const [editing, setEditing] = useState<Set<string>>(() => new Set(initialEditingId && banners.some((banner) => banner.id === initialEditingId) ? [initialEditingId] : []));
  const [pendingUploads, setPendingUploads] = useState<Set<string>>(() => new Set());
  const [scheduleValues, setScheduleValues] = useState<Record<string, { startsAt: string; endsAt: string }>>(() =>
    Object.fromEntries(banners.map(banner => [banner.id, {
      startsAt: formatBannerDateTime(banner.starts_at, 0),
      endsAt: formatBannerDateTime(banner.ends_at, 0),
    }])),
  );
  const orderRank = new Map(order.map((id, index) => [id, index]));
  const ordered = [...banners].sort((a, b) => (orderRank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (orderRank.get(b.id) ?? Number.MAX_SAFE_INTEGER) || a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  function setUploadBusy(key: string, busy: boolean) {
    setPendingUploads(current => {
      const next = new Set(current);
      if (busy) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  function move(index: number, offset: number) {
    const destination = index + offset;
    if (destination < 0 || destination >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[destination]] = [next[destination], next[index]];
    setOrder(next.map(item => item.id));
  }
  function toggleEditing(banner: ManagedBanner) {
    const offset = new Date().getTimezoneOffset();
    setScheduleValues(current => ({
      ...current,
      [banner.id]: {
        startsAt: formatBannerDateTime(banner.starts_at, offset),
        endsAt: formatBannerDateTime(banner.ends_at, offset),
      },
    }));
    setEditing(current => {
      const next = new Set(current);
      if (next.has(banner.id)) next.delete(banner.id);
      else next.add(banner.id);
      return next;
    });
  }
  return <>
    {ordered.length > 1 ? <form action={reorderBanners} className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3">
      <input type="hidden" name="banner_ids" value={JSON.stringify(ordered.map(item => item.id))}/>
      <p className="text-sm text-[var(--muted)]">رتّب الشرائح بالأسهم ثم احفظ الترتيب.</p><button className="rounded-lg bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">حفظ الترتيب</button>
    </form> : null}
    <div className="mt-4 grid gap-3">{ordered.map((banner, index) => <article key={banner.id} className="grid gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 lg:grid-cols-[140px_1fr]">
      <div className="flex items-start gap-3 lg:block">{safeRemoteImage(banner.image_desktop) ? <Image src={safeRemoteImage(banner.image_desktop)!} alt="" width={140} height={80} className="h-20 w-36 rounded-lg object-cover"/> : null}<div className="grid gap-2 lg:mt-3 lg:grid-cols-2"><button type="button" disabled={index===0} onClick={()=>move(index,-1)} aria-label="تحريك للأعلى" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-40">↑</button><button type="button" disabled={index===ordered.length-1} onClick={()=>move(index,1)} aria-label="تحريك للأسفل" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-40">↓</button></div></div>
      <div className="min-w-0"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{localized(banner.title)}</p><p className="mt-1 text-xs text-[var(--muted)]">الترتيب الحالي {banner.sort_order} · {banner.is_active ? "نشط" : "متوقف"}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-expanded={editing.has(banner.id)} onClick={() => toggleEditing(banner)} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{editing.has(banner.id) ? "إغلاق التعديل" : "تعديل البنر"}</button>
          <form action={updateBannerStatus} onSubmit={event=>{if((event.nativeEvent as SubmitEvent).submitter && ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value==="delete" && !window.confirm("حذف هذا البنر من المتجر؟ لن تُحذف ملفات الصور من التخزين.")) event.preventDefault();}} className="flex gap-2"><input type="hidden" name="banner_id" value={banner.id}/><button name="banner_action" value={banner.is_active?"pause":"activate"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{banner.is_active?"إيقاف":"تفعيل"}</button><button name="banner_action" value="delete" className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-600">حذف</button></form>
        </div>
      </div>
      {editing.has(banner.id) ? <form action={updateBanner} onSubmit={event => captureBannerTimezoneOffset(event.currentTarget)} className="mt-4 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
        <BannerTimezoneOffsetField/>
        <input type="hidden" name="original_starts_at" value={banner.starts_at ?? ""}/>
        <input type="hidden" name="original_ends_at" value={banner.ends_at ?? ""}/>
        <input type="hidden" name="banner_id" value={banner.id}/><label className="grid gap-1 text-xs text-[var(--muted)]">عنوان داخلي<input name="title" defaultValue={localized(banner.title)} required maxLength={160} className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"/></label>
        <label className="grid gap-1 text-xs text-[var(--muted)]">ترتيب البنر<input name="sort_order" type="number" min={0} defaultValue={banner.sort_order} required className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"/></label>
        <label className="grid gap-1 text-xs text-[var(--muted)]">مدة العرض (ثوانٍ)<input name="display_duration_seconds" type="number" min={3} max={30} defaultValue={banner.display_duration_seconds ?? 6} required className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"/></label>
        <div><ImageUploadField name="image_desktop" label="صورة سطح المكتب" purpose="banner" defaultValue={banner.image_desktop} required onBusyChange={busy => setUploadBusy(`${banner.id}:desktop`, busy)}/></div><div><ImageUploadField name="image_mobile" label="صورة الهاتف" purpose="banner" defaultValue={banner.image_mobile ?? ""} onBusyChange={busy => setUploadBusy(`${banner.id}:mobile`, busy)}/></div>
        <label className="grid gap-1 text-xs text-[var(--muted)]">رابط العرض<input name="target_url" defaultValue={banner.target_url ?? ""} placeholder="/used-market أو رابط كامل إلى الموقع" className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"/></label>
        <label className="grid gap-1 text-xs text-[var(--muted)]">بداية العرض<input name="starts_at" type="datetime-local" value={scheduleValues[banner.id]?.startsAt ?? ""} onChange={event => setScheduleValues(current => ({ ...current, [banner.id]: { ...current[banner.id], startsAt: event.currentTarget.value } }))} className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"/></label>
        <label className="grid gap-1 text-xs text-[var(--muted)]">نهاية العرض<input name="ends_at" type="datetime-local" value={scheduleValues[banner.id]?.endsAt ?? ""} onChange={event => setScheduleValues(current => ({ ...current, [banner.id]: { ...current[banner.id], endsAt: event.currentTarget.value } }))} className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]"/></label>
        <BannerSubmitButton disabled={pendingUploads.has(`${banner.id}:desktop`) || pendingUploads.has(`${banner.id}:mobile`)} uploadingLabel="جارٍ رفع الصور…" label="حفظ التعديلات" className="rounded-xl border border-[var(--line)] px-4 py-3 font-bold sm:self-end"/>
      </form> : null}</div>
    </article>)}</div>
  </>;
}
