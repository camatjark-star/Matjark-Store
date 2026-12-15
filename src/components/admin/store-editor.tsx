"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateAdminStore } from "@/app/actions";
import { displayText } from "@/lib/localization";
import { uploadImageFile } from "@/lib/media/upload-image-client";
import { StoreOwnerPicker, type StoreOwner } from "@/components/admin/store-owner-picker";
import type { Category } from "@/lib/marketplace";

type Store = {
  id: string; owner_id: string; business_name: string; owner_name: string; slug: string; phone: string; email: string;
  commercial_register: string; tax_number: string; store_address: string;
  latitude: number | null; longitude: number | null; logo_url: string | null;
  banner_url: string | null; description: unknown; additional_phones: string[];
  city: string | null; region: string | null; specialization: string | null;
  social_links: unknown; settings: unknown; documents: unknown;
  national_id_front_url: string; national_id_back_url: string; is_open: boolean;
  rejection_reason: string | null;
};

function descriptionOf(value: unknown) {
  if (typeof value === "string") return displayText(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return displayText(String(record.ar || record.en || ""));
  }
  return "";
}

function jsonText(value: unknown, fallback: unknown) {
  return JSON.stringify(value ?? fallback, null, 2);
}

function field(label: string, name: string, defaultValue = "", type = "text") {
  return <label key={name} className="grid gap-1 text-sm font-bold">{label}
    <input name={name} type={type} defaultValue={defaultValue} maxLength={240}
      className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
  </label>;
}

export function StoreEditor({ store, categories, selected, owner, canTransfer = false, canEditPrivateFields = false }: {
  store: Store;
  categories: Category[];
  selected: string[];
  owner: StoreOwner | null;
  canTransfer?: boolean;
  canEditPrivateFields?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (canTransfer) {
      const requestedOwner = String(new FormData(event.currentTarget).get("owner_id") || "");
      if (requestedOwner && requestedOwner !== store.owner_id
        && !window.confirm("هل تؤكد نقل ملكية هذا المتجر؟ ستبقى المنتجات والطلبات والسجلات المالية مرتبطة بالمتجر.")) return;
    }
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const uploadedUrls: string[] = [];
    try {
      for (const key of ["logo_file", "banner_file"]) {
        const file = form.get(key);
        form.delete(key);
        if (!(file instanceof File) || !file.size) continue;
        if (file.size > 8 * 1024 * 1024) throw new Error("image");
        const result = await uploadImageFile(file, "admin-store", store.id);
        uploadedUrls.push(result.url);
        form.set(key === "logo_file" ? "logo_url" : "banner_url", result.url);
      }

      const saved = await updateAdminStore(form);
      if (!saved.ok) {
        setMessage(saved.error === "duplicate"
          ? "الرابط المختصر مستخدم من متجر آخر. اختر رابطاً مختلفاً."
          : saved.error === "invalid"
            ? "تحقق من الحقول المطلوبة وصيغ البريد والهاتف والموقع والروابط."
            : "تعذر الحفظ. لم تتغير بيانات المتجر؛ راجع الصلاحيات والتصنيفات ثم أعد المحاولة.");
        return;
      }
      router.refresh();
      setMessage("تم حفظ بيانات المتجر بنجاح.");
    } catch (error) {
      setMessage(error instanceof Error && error.message === "image"
        ? "تحقق من نوع الصورة وحجمها (8 ميغابايت كحد أقصى)."
        : uploadedUrls.length
          ? "تعذر حفظ البيانات. رُفعت الصور لكن لم تُربط بالمتجر؛ أعد المحاولة أو تواصل مع المسؤول."
          : "تعذر رفع الصورة أو حفظ بيانات المتجر. بقيت البيانات المدخلة كما هي.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-5 grid gap-5 rounded-2xl border border-[var(--line)] p-5 sm:grid-cols-2" dir="rtl">
    <input type="hidden" name="vendor_id" value={store.id}/>
    <section className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <h2 className="text-xl font-black sm:col-span-2">بيانات المتجر</h2>
      {field("اسم المتجر", "business_name", displayText(store.business_name))}
      {field("الرابط المختصر", "slug", store.slug)}
      {field("اسم المسؤول عن المتجر", "owner_name", displayText(store.owner_name))}
      {field("بريد التواصل التجاري", "email", store.email, "email")}
      {field("الهاتف الأساسي", "phone", store.phone, "tel")}
      {field("أرقام الهواتف الإضافية (افصل بينها بفاصلة أو سطر)", "additional_phones", store.additional_phones.join(", "), "tel")}
      {field("التخصص", "specialization", store.specialization ?? "")}
      {field("المحافظة", "region", store.region ?? "")}
      {field("المنطقة / المدينة", "city", store.city ?? "")}
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">العنوان
        <input name="store_address" defaultValue={store.store_address} maxLength={240} required className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">الوصف
        <textarea name="description" rows={4} maxLength={2000} defaultValue={descriptionOf(store.description)} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
      </label>
      {field("خط العرض", "latitude", store.latitude === null ? "" : String(store.latitude), "number")}
      {field("خط الطول", "longitude", store.longitude === null ? "" : String(store.longitude), "number")}
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">روابط التواصل الاجتماعي (JSON)
        <textarea name="social_links" rows={4} defaultValue={jsonText(store.social_links, {})} className="rounded-xl border border-[var(--line)] px-3 py-3 font-mono text-sm font-normal"/>
      </label>
    </section>

    {canEditPrivateFields ? <section className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <h2 className="text-xl font-black sm:col-span-2">السجلات والبيانات الخاصة</h2>
      {field("السجل التجاري", "commercial_register", store.commercial_register)}
      {field("الرقم الضريبي", "tax_number", store.tax_number)}
      {field("رابط ملف الهوية (الوجه)", "national_id_front_url", store.national_id_front_url)}
      {field("رابط ملف الهوية (الظهر)", "national_id_back_url", store.national_id_back_url)}
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">مستندات المتجر (JSON array)
        <textarea name="documents" rows={4} defaultValue={jsonText(store.documents, [])} className="rounded-xl border border-[var(--line)] px-3 py-3 font-mono text-sm font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">إعدادات المتجر (JSON object)
        <textarea name="settings" rows={5} defaultValue={jsonText(store.settings, {})} className="rounded-xl border border-[var(--line)] px-3 py-3 font-mono text-sm font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">ملاحظة الرفض (إن وجدت)
        <textarea name="rejection_reason" rows={3} maxLength={500} defaultValue={store.rejection_reason ?? ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
      </label>
    </section> : null}

    {canTransfer ? <section className="sm:col-span-2">
      <h2 className="mb-3 text-xl font-black">مالك المتجر والحساب المرتبط</h2>
      <StoreOwnerPicker initialOwner={owner} initialOwners={owner ? [owner] : []}/>
      <p className="mt-2 text-xs leading-6 text-[var(--muted)]">لا يتغير بريد دخول الحساب عند تعديل بريد التواصل التجاري. نقل الملكية لا ينقل المنتجات أو الطلبات أو السجلات إلى متجر آخر.</p>
    </section> : <section className="sm:col-span-2">
      <h2 className="mb-2 text-lg font-black">حساب المالك المرتبط</h2>
      <p className="rounded-xl bg-[var(--surface)] p-3 text-sm">الحساب: {owner?.full_name || owner?.email || store.owner_id} · بريد الدخول: {owner?.email || "غير متاح"} · هاتف الحساب: {owner?.phone || "غير مسجل"}</p>
    </section>}

    <section className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <h2 className="text-xl font-black sm:col-span-2">التصنيفات والصور والحالة التشغيلية</h2>
      <div className="grid gap-2 sm:col-span-2">
        <p className="text-sm font-bold">الأقسام الرئيسية</p>
        {categories.map((category) => {
          const active = (category as Category & { is_active?: boolean }).is_active !== false;
          const checked = selected.includes(category.id);
          return <label key={category.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="category_ids" value={category.id} defaultChecked={checked} disabled={!active && !checked}/>
            {typeof category.name === "string" ? displayText(category.name) : displayText(category.name?.ar || category.name?.en)}
            {!active ? <span className="text-xs text-[var(--muted)]">(غير نشط - مرتبط حالياً)</span> : null}
          </label>;
        })}
      </div>
      <label className="grid gap-1 text-sm font-bold">شعار المتجر
        <input name="logo_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
        <input type="hidden" name="logo_url" value={store.logo_url || ""}/>
      </label>
      <label className="grid gap-1 text-sm font-bold">صورة الغلاف
        <input name="banner_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
        <input type="hidden" name="banner_url" value={store.banner_url || ""}/>
      </label>
      <label className="flex items-center gap-2 text-sm font-bold sm:col-span-2">
        <input type="checkbox" name="is_open" defaultChecked={store.is_open}/>المتجر مفتوح للعملاء
      </label>
    </section>
    <button disabled={busy} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-60 sm:col-span-2">
      {busy ? "جارٍ الحفظ..." : "حفظ جميع التعديلات"}
    </button>
    {message ? <p role="status" className="text-sm sm:col-span-2">{message}</p> : null}
  </form>;
}
