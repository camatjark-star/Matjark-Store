"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { createAdminStore, createAdminStoreOwner, updateAdminStoreMedia } from "@/app/actions";
import { uploadImageFile } from "@/lib/media/upload-image-client";
import { isValidStorePhone, normalizeStorePhone } from "@/lib/phone";
import { StoreOwnerPicker, type StoreOwner } from "@/components/admin/store-owner-picker";
import type { Category } from "@/lib/marketplace";

function field(label: string, name: string, type = "text", required = false) {
  return <label key={name} className="grid gap-1 text-sm font-bold">{label}
    <input name={name} type={type} required={required} maxLength={type === "email" ? 160 : 240}
      className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
  </label>;
}

function storeCreationErrorMessage(code: string) {
  switch (code) {
    case "documents":
      return "ارفع صورتي الهوية بصيغة PNG أو JPG أو WebP وبحجم لا يتجاوز 8 ميغابايت.";
    case "documents_upload":
      return "تعذر رفع صور الهوية. تحقق من الصلاحيات والاتصال ثم أعد المحاولة.";
    case "owner":
      return "اختر حساب مالك موجوداً أو أنشئ حساباً جديداً ببريد صحيح.";
    case "required":
      return "أكمل بيانات المالك والمتجر المطلوبة.";
    case "invalid":
      return "تحقق من أطوال الحقول المدخلة وصيغ البيانات.";
    case "length":
      return "بعض الحقول تتجاوز الحد المسموح؛ راجع الاسم والعنوان والسجل التجاري والرقم الضريبي.";
    case "category":
      return "اختر قسماً واحداً على الأقل في خطوة التصنيف والتواصل.";
    case "email":
      return "أدخل بريداً إلكترونياً صحيحاً لا يتجاوز 160 حرفاً.";
    case "phone":
      return "تحقق من رقم الهاتف؛ يجب أن يتكون من 6 إلى 30 خانة أو رمزاً مسموحاً.";
    case "duplicate":
      return "تعذر الحفظ بسبب تعارض في بيانات المتجر.";
    case "save":
      return "تعذر حفظ المتجر في قاعدة البيانات. تحقق من التصنيفات أو حاول مجدداً.";
    default:
      return code;
  }
}

export function NewStoreForm({ categories, owners }: { categories: Category[]; owners: StoreOwner[] }) {
  const router = useRouter();
  const requestId = useRef("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [step, setStep] = useState(1);
  const [ownerName, setOwnerName] = useState("");
  const [ownerNameFromAccount, setOwnerNameFromAccount] = useState(false);
  const [ownerMode, setOwnerMode] = useState<"existing" | "new">("existing");
  const [resolvedOwner, setResolvedOwner] = useState<StoreOwner | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const db = createClient();
    const documentsBucket = db.storage.from("vendor-documents");
    let ownerId = String(form.get("owner_id") || "");
    let ownerAccountCreated = false;
    const uploadedDocuments: string[] = [];

    try {
      if (!requestId.current) requestId.current = crypto.randomUUID();
      form.set("request_id", requestId.current);

      const requiredFiles = ["national_id_front", "national_id_back"].map((key) => form.get(key));
      if (requiredFiles.some((file) => !(file instanceof File) || !file.size || file.size > 8 * 1024 * 1024
        || !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
        throw new Error("documents");
      }

      const email = String(form.get("email") || "").trim().toLowerCase();
      const phone = normalizeStorePhone(String(form.get("phone") || ""));
      form.set("phone", phone);
      const newOwnerName = String(form.get("owner_name") || "").trim();
      const businessName = String(form.get("business_name") || "").trim();
      const address = String(form.get("store_address") || "").trim();
      const commercialRegister = String(form.get("commercial_register") || "").trim();
      const taxNumber = String(form.get("tax_number") || "").trim();
      const categoryIds = form.getAll("category_ids").map(String).filter((id) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));
      if (!newOwnerName || !businessName || !phone || !commercialRegister || !taxNumber || !address) {
        throw new Error("required");
      }
      if (newOwnerName.length > 120 || businessName.length > 120 || address.length > 240
        || commercialRegister.length > 80 || taxNumber.length > 80) {
        throw new Error("length");
      }
      if (!categoryIds.length) throw new Error("category");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) throw new Error("email");
      if (!isValidStorePhone(phone)) throw new Error("phone");

      if (!ownerId && ownerMode === "new") {
        const ownerEmail = email;
        const ownerForm = new FormData();
        ownerForm.set("email", ownerEmail);
        ownerForm.set("owner_name", newOwnerName);
        const invited = await createAdminStoreOwner(ownerForm);
        if (!invited.ok || !invited.owner) {
          const ownerError = invited.error === "exists"
            ? "هذا البريد مرتبط بحساب موجود بالفعل. اختر الحساب من قائمة الحسابات الموجودة."
            : invited.error === "setup"
              ? "إعدادات إرسال دعوات الحسابات غير مكتملة."
              : invited.error === "profile"
                ? "تمت محاولة إنشاء الحساب لكن تعذر تفعيله. أعد المحاولة أو تحقق من الحسابات."
                : invited.error === "invalid"
                  ? "تحقق من الاسم والبريد الإلكتروني والبيانات المطلوبة."
                  : "تعذر إنشاء الحساب أو إرسال دعوته. تحقق من البريد وحاول مجدداً.";
          throw new Error(ownerError);
        }
        ownerAccountCreated = invited.created === true;
        ownerId = invited.owner.id;
        form.set("owner_id", ownerId);
        setResolvedOwner(invited.owner);
        setOwnerMode("existing");
        setOwnerName(invited.owner.full_name || newOwnerName);
        setOwnerNameFromAccount(true);
      }

      if (!/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error("owner");
      for (const key of ["national_id_front", "national_id_back"]) {
        const file = form.get(key);
        if (!(file instanceof File)) throw new Error("documents");
        const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = `${ownerId}/stores/${crypto.randomUUID()}.${extension}`;
        const { error } = await documentsBucket.upload(path, file, { contentType: file.type });
        if (error) throw new Error("documents_upload");
        uploadedDocuments.push(path);
        form.delete(key);
        form.set(key === "national_id_front" ? "national_id_front_url" : "national_id_back_url", path);
      }

      const created = await createAdminStore(form);
      if (!created.ok || !created.id) {
        throw new Error(created.error || "save");
      }

      let mediaError = false;
      for (const key of ["logo_file", "banner_file"]) {
        const file = form.get(key);
        if (!(file instanceof File) || !file.size) continue;
        try {
          const uploaded = await uploadImageFile(file, "admin-store", created.id);
          form.set(key === "logo_file" ? "logo_url" : "banner_url", uploaded.url);
        } catch {
          mediaError = true;
        }
      }
      if (form.get("logo_url") || form.get("banner_url")) {
        form.set("vendor_id", created.id);
        const saved = await updateAdminStoreMedia(form);
        if (!saved.ok) mediaError = true;
      }

      if (mediaError) {
        setMessage("تم إنشاء المتجر وحفظ بياناته. تعذر إكمال رفع إحدى الصور؛ يمكنك إكمالها من صفحة تعديل المتجر.");
      }
      router.push(`/admin/stores/${created.id}${mediaError ? "?media=error" : ""}`);
      router.refresh();
    } catch (error) {
      const errorMessage = error instanceof Error
        ? storeCreationErrorMessage(error.message)
        : "تعذر إنشاء المتجر. بقيت البيانات المدخلة كما هي.";
      const ownerNote = ownerAccountCreated
        ? " أُنشئ حساب المالك وأُرسلت إليه دعوة التفعيل؛ تم الاحتفاظ بالحساب المحدد ويمكنك إعادة محاولة إنشاء المتجر."
        : "";
      setMessage(`${errorMessage}${uploadedDocuments.length
        ? " حُفظت ملفات الهوية في التخزين ولم تُحذف تلقائياً لتجنب حذف ملف مرتبط بعملية حفظ مكتملة."
        : ""}${ownerNote}`);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} noValidate className="grid gap-5 rounded-2xl border border-[var(--line)] p-5 sm:grid-cols-2" dir="rtl">
    <div className="sm:col-span-2 rounded-2xl bg-[var(--surface)] p-3">
      <div className="grid grid-cols-3 gap-2">{["المالك والبيانات","التصنيف والتواصل","الهوية والمراجعة"].map((label,index)=><button type="button" key={label} onClick={()=>setStep(index+1)} className={`min-h-10 rounded-xl text-xs font-bold ${step===index+1?"bg-[var(--ink)] text-white":"bg-white text-[var(--muted)]"}`}>{index+1}. {label}</button>)}</div>
    </div>
    <div className={`${step===1?"":"hidden"} grid gap-3 sm:col-span-2`}>
      <StoreOwnerPicker initialOwners={owners} allowNewAccount mode={ownerMode} resolvedOwner={resolvedOwner} onModeChange={setOwnerMode} onOwnerChange={(owner) => {
        const name = owner?.full_name?.trim() ?? "";
        setOwnerName(name);
        setOwnerNameFromAccount(Boolean(name));
      }}/>
      {ownerNameFromAccount
        ? <><input type="hidden" name="owner_name" value={ownerName}/><p className="text-xs text-[var(--muted)]">اسم المالك مأخوذ من الحساب المرتبط.</p></>
        : <label className="grid gap-1 text-sm font-bold">اسم المالك
          <input name="owner_name" value={ownerName} onChange={(event) => setOwnerName(event.target.value)} required maxLength={120} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
        </label>}
    </div>
    <section className={`${step===1?"":"hidden"} grid gap-3 sm:col-span-2 sm:grid-cols-2`}>
      <h2 className="text-lg font-black sm:col-span-2">بيانات المتجر الأساسية</h2>
      {field("اسم المتجر", "business_name", "text", true)}
      {field(ownerMode === "new" ? "البريد الجديد للمالك ودعوة الحساب" : "بريد التواصل التجاري", "email", "email", true)}
      {field("الهاتف الأساسي", "phone", "tel", true)}
      {field("السجل التجاري", "commercial_register", "text", true)}
      {field("الرقم الضريبي", "tax_number", "text", true)}
      {field("التخصص", "specialization")}
      {field("المحافظة", "region")}
      {field("المنطقة / المدينة", "city")}
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">عنوان المتجر
        <input name="store_address" required maxLength={240} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">وصف المتجر
        <textarea name="description" rows={4} maxLength={2000} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
      </label>
    </section>

    <section className={`${step===2?"":"hidden"} grid gap-3 sm:col-span-2 sm:grid-cols-2`}>
      <h2 className="text-lg font-black sm:col-span-2">التصنيف والتواصل</h2>
      <div className="grid gap-2 sm:col-span-2">
        <p className="text-sm font-bold">الأقسام الرئيسية</p>
        {categories.map((category) => <label key={category.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="category_ids" value={category.id}/>
          {typeof category.name === "string" ? category.name : category.name?.ar || category.name?.en}
        </label>)}
      </div>
    </section>

    <section className={`${step===3?"":"hidden"} grid gap-3 sm:col-span-2 sm:grid-cols-2`}>
      <h2 className="text-lg font-black sm:col-span-2">الهوية والصور</h2>
      <label className="grid gap-1 text-sm font-bold">صورة الهوية (الوجه)
        <input name="national_id_front" type="file" required accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold">صورة الهوية (الظهر)
        <input name="national_id_back" type="file" required accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold">شعار المتجر
        <input name="logo_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
      </label>
      <label className="grid gap-1 text-sm font-bold">صورة الغلاف
        <input name="banner_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/>
      </label>
    </section>

    <p className="text-xs leading-6 text-[var(--muted)] sm:col-span-2">
      {ownerMode === "new" ? "سيُنشأ حساب تاجر بهذا البريد وتُرسل دعوة لتفعيله. ينشأ المتجر قيد المراجعة ولا يظهر للعملاء قبل الاعتماد." : "بريد التواصل ورقم الهاتف هنا خاصان بالمتجر ولا يغيران بيانات دخول المالك. ينشأ المتجر قيد المراجعة ولا يصبح ظاهراً قبل الاعتماد."}
    </p>
    {step>1?<button type="button" onClick={()=>setStep(step-1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 text-sm font-bold">السابق</button>:<span/>}
    {step<3?<button type="button" onClick={()=>setStep(step+1)} className="min-h-11 justify-self-end rounded-xl bg-[var(--ink)] px-5 text-sm font-bold text-white">الخطوة التالية</button>:<button disabled={busy || !categories.length}
      className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-50 sm:col-span-2">
      {busy ? "جارٍ إنشاء المتجر..." : "إنشاء المتجر"}
    </button>}
    {message ? <p role="alert" className="text-sm text-red-700 sm:col-span-2">{message}</p> : null}
  </form>;
}
