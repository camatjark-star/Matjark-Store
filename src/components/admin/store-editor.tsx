"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateAdminStore } from "@/app/actions";
import { displayText } from "@/lib/localization";
import { safeRemoteImage, type Category } from "@/lib/marketplace";
import { uploadImageFile } from "@/lib/media/upload-image-client";
import { StoreOwnerPicker, type StoreOwner } from "@/components/admin/store-owner-picker";
import { StoreLocationFields } from "@/components/maps/store-location-fields";

type Store = {
  id: string;
  owner_id: string;
  business_name: string;
  owner_name: string;
  slug: string;
  phone: string;
  email: string;
  commercial_register: string;
  tax_number: string;
  store_address: string;
  latitude: number | null;
  longitude: number | null;
  logo_url: string | null;
  banner_url: string | null;
  description: unknown;
  city: string | null;
  region: string | null;
  specialization: string | null;
  documents: unknown;
  national_id_front_url: string;
  national_id_back_url: string;
  is_open: boolean;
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

function field(label: string, name: string, defaultValue = "", type = "text", required = false) {
  const maxLength = ["commercial_register", "tax_number"].includes(name) ? 80 : name === "business_name" ? 120 : 240;
  return <label key={name} className="grid gap-1 text-sm font-bold">
    {label}
    <input name={name} type={type} defaultValue={defaultValue} maxLength={maxLength} required={required}
      className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal text-[var(--ink)]"/>
  </label>;
}

export function StoreEditor({ store, categories, selected, owner, canTransfer = false, canViewPrivateFields = false }: {
  store: Store;
  categories: Category[];
  selected: string[];
  owner: StoreOwner | null;
  canTransfer?: boolean;
  canViewPrivateFields?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (canTransfer) {
      const requestedOwner = String(form.get("owner_id") || "");
      if (requestedOwner && requestedOwner !== store.owner_id
        && !window.confirm("هل تؤكد نقل ملكية هذا المتجر؟ ستبقى المنتجات والطلبات والسجلات المالية مرتبطة بالمتجر.")) return;
    }
    const requestedCategories = form.getAll("category_ids").map(String);
    if (selected.some((categoryId) => !requestedCategories.includes(categoryId))
      && !window.confirm("سيتم نقل المنتجات المرتبطة بالقسم المستبعد إلى القسم الجديد، مع الحفاظ على بيانات المنتجات والطلبات. هل تريد المتابعة؟")) return;

    setBusy(true);
    setMessage("");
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
          ? "معرّف الرابط أو إحدى البيانات الفريدة مستخدمة بالفعل؛ اختر رابطاً آخر."
          : saved.error === "invalid"
            ? "تحقق من اسم المتجر وصيغ التواصل واختر تصنيفاً واحداً على الأقل."
            : saved.error === "slug"
              ? "أدخل معرّفاً صالحاً يتكوّن من أحرف إنجليزية وأرقام وشرطات."
              : saved.error === "category_target"
                ? "اختر تصنيفاً جديداً واحداً لنقل المنتجات المرتبطة بالقسم المستبعد إليه؛ لم تُحفظ التعديلات."
            : "تعذر الحفظ. لم تتغير البيانات؛ تحقق من الصلاحيات والاتصال ثم أعد المحاولة.");
        return;
      }
      router.refresh();
      setMessage("تم حفظ بيانات المتجر بنجاح.");
    } catch (error) {
      setMessage(error instanceof Error && error.message === "image"
        ? "تحقق من نوع الصورة وحجمها (8 ميغابايت كحد أقصى)."
        : uploadedUrls.length
          ? "تعذر حفظ البيانات. رُفعت الصور لكن لم تُربط بالمتجر؛ أعد المحاولة أو تواصل مع المسؤول."
          : "تعذر رفع الصورة أو حفظ بيانات المتجر. بقيت المدخلات كما هي.");
    } finally {
      setBusy(false);
    }
  }

  const logo = safeRemoteImage(store.logo_url);
  const banner = safeRemoteImage(store.banner_url);
  const documents = Array.isArray(store.documents) ? store.documents.length : 0;
  const hasIdentity = Boolean(store.national_id_front_url && store.national_id_back_url);

  return <form onSubmit={submit} className="mt-5 grid gap-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 text-[var(--ink)]" dir="rtl">
    <input type="hidden" name="vendor_id" value={store.id}/>

    <section className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">البيانات الأساسية</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">الاسم ومعرّف رابط المتجر مطلوبان؛ الوصف والتخصص اختياريان.</p>
      </div>
      {field("اسم المتجر", "business_name", displayText(store.business_name), "text", true)}
      <label className="grid gap-1 text-sm font-bold">
        معرّف المتجر في الرابط
        <span dir="ltr" className="flex items-center overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] font-normal text-[var(--muted)]">
          <span className="shrink-0 border-r border-[var(--line)] px-3 py-3">/stores/</span>
          <input name="slug" type="text" defaultValue={store.slug} required maxLength={90}
            pattern="[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*" title="استخدم أحرفاً إنجليزية وأرقاماً وشرطة بين الكلمات."
            className="min-w-0 flex-1 bg-transparent px-3 py-3 text-[var(--ink)] outline-none"/>
        </span>
        <span className="text-xs font-normal text-[var(--muted)]">الرابط الحالي: /stores/{store.slug}</span>
      </label>
      {field("التخصص أو النشاط", "specialization", store.specialization ?? "")}
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">وصف المتجر
        <textarea name="description" rows={4} maxLength={2000} defaultValue={descriptionOf(store.description)}
          className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal text-[var(--ink)]"/>
      </label>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">بيانات التواصل</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">اترك الهاتف أو البريد فارغاً للإبقاء على القيمة الحالية.</p>
      </div>
      {field("هاتف المتجر", "phone", store.phone, "tel")}
      {field("بريد التواصل التجاري", "email", store.email, "email")}
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">العنوان والتصنيف</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">اترك العنوان فارغاً للإبقاء عليه. يجب ربط المتجر بتصنيف نشط واحد على الأقل.</p>
      </div>
      {field("المحافظة", "region", store.region ?? "")}
      {field("المدينة أو المنطقة", "city", store.city ?? "")}
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">العنوان التفصيلي
        <input name="store_address" defaultValue={store.store_address} maxLength={240}
          className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal text-[var(--ink)]"/>
      </label>
      <StoreLocationFields latitude={store.latitude} longitude={store.longitude}/>
      <fieldset className="grid gap-2 sm:col-span-2">
        <legend className="text-sm font-bold">تصنيف المتجر</legend>
        <p className="text-xs font-normal text-[var(--muted)]">عند نقل المتجر من قسم، تنتقل المنتجات المرتبطة بالقسم المستبعد إلى القسم الجديد؛ وتبقى بيانات المنتجات والطلبات كما هي.</p>
        {categories.map((category) => {
          const active = (category as Category & { is_active?: boolean }).is_active !== false;
          const checked = selected.includes(category.id);
          return <label key={category.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="category_ids" value={category.id} defaultChecked={checked} disabled={!active && !checked}/>
            {typeof category.name === "string" ? displayText(category.name) : displayText(category.name?.ar || category.name?.en)}
            {!active ? <span className="text-xs text-[var(--muted)]">(غير نشط - مرتبط حالياً)</span> : null}
          </label>;
        })}
      </fieldset>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">صور المتجر</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">الشعار والغلاف اختياريان؛ الرفع يتم إلى تخزين Matjark.</p>
      </div>
      <label className="grid gap-2 text-sm font-bold">
        شعار المتجر
        {logo ? <Image src={logo} alt="معاينة شعار المتجر" width={96} height={72} className="h-[72px] w-24 rounded-lg border border-[var(--line)] object-cover"/> : <span className="grid h-[72px] w-24 place-items-center rounded-lg border border-dashed border-[var(--line)] text-xs text-[var(--muted)]">لا يوجد شعار</span>}
        <input name="logo_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
        <input type="hidden" name="logo_url" value={store.logo_url || ""}/>
      </label>
      <label className="grid gap-2 text-sm font-bold">
        صورة الغلاف
        {banner ? <Image src={banner} alt="معاينة غلاف المتجر" width={160} height={72} className="h-[72px] w-40 rounded-lg border border-[var(--line)] object-cover"/> : <span className="grid h-[72px] w-40 place-items-center rounded-lg border border-dashed border-[var(--line)] text-xs text-[var(--muted)]">لا يوجد غلاف</span>}
        <input name="banner_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
        <input type="hidden" name="banner_url" value={store.banner_url || ""}/>
      </label>
    </section>

    <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <h2 className="text-xl font-black sm:col-span-2">حالة المتجر</h2>
      <input type="hidden" name="is_open" value="false"/>
      <label className="flex items-center gap-2 text-sm font-bold sm:col-span-2">
        <input type="checkbox" name="is_open" value="true" defaultChecked={store.is_open}/>
        المتجر مفتوح للعملاء
      </label>
      <p className="text-xs leading-6 text-[var(--muted)] sm:col-span-2">حالة الاعتماد وإيقاف المتجر إدارياً تُدار من إجراءات الإدارة المخصصة.</p>
    </section>

    {canViewPrivateFields ? <section className="grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-xl font-black">بيانات التسجيل المحمية</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">يمكن للإدارة المخوّلة تعديل أرقام التسجيل. لا نعرض مسارات ملفات الهوية أو حقول JSON الخام.</p>
      </div>
      {field("رقم السجل التجاري", "commercial_register", store.commercial_register ?? "")}
      {field("الرقم الضريبي", "tax_number", store.tax_number ?? "")}
      <p className="text-xs text-[var(--muted)] sm:col-span-2">ملفات الهوية {hasIdentity ? "موجودة" : "غير مكتملة"} · مستندات إضافية: {documents}</p>
    </section> : null}

    {canTransfer ? <section className="grid gap-3 border-t border-[var(--line)] pt-5">
      <div>
        <h2 className="text-xl font-black">مالك المتجر</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">نقل الملكية متاح لصاحب صلاحية الإدارة العليا فقط، وتبقى الطلبات والمنتجات والسجلات المالية مرتبطة بالمتجر.</p>
      </div>
      <StoreOwnerPicker initialOwner={owner} initialOwners={owner ? [owner] : []}/>
    </section> : <section className="grid gap-2 border-t border-[var(--line)] pt-5">
      <h2 className="text-xl font-black">المالك والحساب المرتبط</h2>
      <p className="rounded-xl bg-[var(--surface)] p-3 text-sm">{owner?.full_name || owner?.email || store.owner_name} · {owner?.email || "بيانات الحساب غير متاحة"}</p>
    </section>}

    <button disabled={busy} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-60">
      {busy ? "جارٍ حفظ التعديلات..." : "حفظ التعديلات"}
    </button>
    {message ? <p role={message.startsWith("تم") ? "status" : "alert"} className="text-sm sm:col-span-2">{message}</p> : null}
  </form>;
}
