"use client";

import { useState } from "react";
import { createNotificationCampaign } from "@/app/actions";

function asIso(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function NotificationCampaignForm({ eligibleCount }: { eligibleCount: number }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [href, setHref] = useState("/store");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  return <form action={createNotificationCampaign} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2">
    <div className="sm:col-span-2"><h2 className="text-lg font-black">إنشاء عرض للعملاء</h2><p className="mt-1 text-xs text-[var(--muted)]">المستهدفون المتوقعون الآن: {eligibleCount} عميل موافق. الحملة لا ترسل للتجار أو الموظفين.</p></div>
    <label className="grid gap-1 text-sm font-bold sm:col-span-2">عنوان العرض
      <input name="title" required maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
    </label>
    <label className="grid gap-1 text-sm font-bold sm:col-span-2">وصف العرض
      <textarea name="body" required maxLength={1000} rows={3} value={body} onChange={(event) => setBody(event.currentTarget.value)} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
    </label>
    <label className="grid gap-1 text-sm font-bold">رابط الصورة (اختياري)
      <input name="image_url" type="text" placeholder="/images/offer.jpg أو https://…" value={image} onChange={(event) => setImage(event.currentTarget.value)} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
    </label>
    <label className="grid gap-1 text-sm font-bold">رابط الوجهة
      <input name="href" value={href} onChange={(event) => setHref(event.currentTarget.value)} required className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
    </label>
    <input type="hidden" name="starts_at" value={startsAt} />
    <input type="hidden" name="ends_at" value={endsAt} />
    <label className="grid gap-1 text-sm font-bold">بدء العرض
      <input type="datetime-local" onChange={(event) => setStartsAt(asIso(event.currentTarget.value))} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
    </label>
    <label className="grid gap-1 text-sm font-bold">انتهاء العرض
      <input type="datetime-local" onChange={(event) => setEndsAt(asIso(event.currentTarget.value))} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
    </label>
    <aside aria-label="معاينة الإشعار" className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:col-span-2">
      <p className="text-xs font-bold text-[var(--muted)]">معاينة الإشعار</p>
      <div className="mt-2 flex items-start gap-3">
        {image && (image.startsWith("/") && !image.startsWith("//") || image.startsWith("https://")) ? <img src={image} alt="" className="h-14 w-14 rounded-lg object-cover" /> : null}
        <div><b>{title || "عنوان العرض"}</b><p className="mt-1 text-sm">{body || "سيظهر وصف العرض هنا."}</p><p className="mt-1 text-xs text-[var(--muted)]">{href}</p></div>
      </div>
    </aside>
    <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white sm:col-span-2">إرسال الآن أو جدولة</button>
  </form>;
}
