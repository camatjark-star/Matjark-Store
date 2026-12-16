"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveStoreSettings } from "@/app/actions";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { displayText } from "@/lib/localization";

type MerchantStore = {
  id: string;
  business_name: string;
  owner_name: string;
  phone: string;
  email: string;
  store_address: string;
  logo_url: string | null;
  banner_url: string | null;
  is_open: boolean;
  description: unknown;
  city: string | null;
  region: string | null;
  specialization: string | null;
};

function descriptionText(value: unknown) {
  if (typeof value === "string") return displayText(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return displayText(String(record.ar || record.en || ""));
  }
  return "";
}

function inputClass() {
  return "rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal text-[var(--ink)]";
}

export function MerchantStoreSettingsForm({ vendor, ownerEmail, categories }: { vendor: MerchantStore; ownerEmail: string; categories: string[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploadCount > 0) return;
    setSaving(true);
    setMessage("");
    setSuccess(false);
    try {
      const result = await saveStoreSettings(new FormData(event.currentTarget));
      if (!result.ok) {
        setMessage(result.error === "invalid"
          ? "تحقق من الاسم وصيغ الهاتف والبريد. أبقينا القيم المدخلة كما هي."
          : result.error === "empty"
            ? "لم يتم تغيير أي بيانات."
            : "تعذر الحفظ. لم تتغير البيانات؛ تحقق من الاتصال والصلاحيات ثم أعد المحاولة.");
        return;
      }
      setSuccess(true);
      setMessage("تم حفظ بيانات المتجر بنجاح.");
      router.refresh();
    } catch {
      setMessage("تعذر الاتصال بالخادم. بقيت المدخلات كما هي؛ أعد المحاولة.");
    } finally {
      setSaving(false);
    }
  }

  const uploading = uploadCount > 0;
  const disabled = saving || uploading;
  return <form onSubmit={submit} className="mt-5 grid gap-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 text-[var(--ink)]" dir="rtl">
    <section className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">البيانات الأساسية</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">اسم المتجر مطلوب. الوصف والتخصص اختياريان.</p>
      </div>
      <label className="grid gap-1 text-sm font-bold">اسم المتجر
        <input name="business_name" required defaultValue={vendor.business_name} maxLength={120} className={inputClass()}/>
      </label>
      <label className="grid gap-1 text-sm font-bold">التخصص أو النشاط
        <input name="specialization" defaultValue={vendor.specialization ?? ""} maxLength={120} className={inputClass()}/>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">وصف المتجر
        <textarea name="description" rows={4} defaultValue={descriptionText(vendor.description)} maxLength={2000} className={inputClass()}/>
      </label>
      <div className="grid gap-1 text-sm sm:col-span-2">
        <span className="font-bold">تصنيف المتجر</span>
        <p className="rounded-xl bg-[var(--surface)] p-3 text-[var(--muted)]">
          {categories.length ? categories.join("، ") : "لا يوجد تصنيف مرتبط"}
          <span className="mt-1 block text-xs">تغيير التصنيف متاح من صلاحيات إدارة المتاجر.</span>
        </p>
      </div>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">بيانات التواصل</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">اترك الهاتف أو البريد أو العنوان فارغاً للإبقاء على قيمته الحالية. يمكن مسح المدينة والتخصص يدوياً.</p>
      </div>
      <label className="grid gap-1 text-sm font-bold">هاتف التواصل
        <input name="phone" type="tel" defaultValue={vendor.phone ?? ""} maxLength={30} className={inputClass()}/>
      </label>
      <label className="grid gap-1 text-sm font-bold">البريد الإلكتروني للتواصل
        <input name="email" type="email" defaultValue={vendor.email ?? ""} maxLength={160} className={inputClass()}/>
      </label>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">العنوان</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">الموقع الجغرافي محفوظ كما هو؛ لا نطلب إعداد خدمة خرائط خارجية.</p>
      </div>
      <label className="grid gap-1 text-sm font-bold">المحافظة
        <input name="region" defaultValue={vendor.region ?? ""} maxLength={100} className={inputClass()}/>
      </label>
      <label className="grid gap-1 text-sm font-bold">المدينة أو المنطقة
        <input name="city" defaultValue={vendor.city ?? ""} maxLength={100} className={inputClass()}/>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">العنوان التفصيلي
        <input name="store_address" defaultValue={vendor.store_address ?? ""} maxLength={240} className={inputClass()}/>
      </label>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">صور المتجر</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">رفع الصور اختياري ويُحفظ في تخزين Matjark.</p>
      </div>
      <ImageUploadField name="logo_url" clearName="clear_logo_url" label="شعار المتجر" purpose="store-logo" defaultValue={vendor.logo_url || ""} onBusyChange={(busy) => setUploadCount((count) => Math.max(0, count + (busy ? 1 : -1)))}/>
      <ImageUploadField name="banner_url" clearName="clear_banner_url" label="صورة الغلاف" purpose="store-cover" defaultValue={vendor.banner_url || ""} onBusyChange={(busy) => setUploadCount((count) => Math.max(0, count + (busy ? 1 : -1)))}/>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5">
      <h2 className="text-xl font-black">حالة المتجر</h2>
      <input type="hidden" name="is_open" value="false"/>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="is_open" value="true" defaultChecked={vendor.is_open}/>
        المتجر مفتوح للعملاء
      </label>
      <p className="text-xs text-[var(--muted)]">هذه الحالة تتحكم في استقبال الطلبات فقط ولا تغير حالة اعتماد المتجر.</p>
    </section>

    <section className="grid gap-2 border-t border-[var(--line)] pt-5">
      <h2 className="text-xl font-black">المالك والحساب المرتبط</h2>
      <p className="rounded-xl bg-[var(--surface)] p-3 text-sm">{vendor.owner_name || "المالك المرتبط بحساب التاجر"} · {ownerEmail || "البريد المرتبط بالحساب غير متاح"}</p>
      <p className="text-xs text-[var(--muted)]">بيانات المالك تُدار من الحساب المرتبط ولا يمكن تغيير الملكية من هذه الصفحة.</p>
    </section>

    <button disabled={disabled} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-60">
      {saving ? "جارٍ حفظ التعديلات..." : uploading ? "انتظر حتى يكتمل رفع الصور..." : "حفظ بيانات المتجر"}
    </button>
    {message ? <p role={success ? "status" : "alert"} className="text-sm">{message}</p> : null}
  </form>;
}
