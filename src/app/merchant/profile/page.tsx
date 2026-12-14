import type { Metadata } from "next";
import { requireMerchant } from "@/lib/auth";
import { saveStoreSettings } from "@/app/actions";
import { ImageUploadField } from "@/components/media/image-upload-field";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ملف التاجر", robots: { index: false, follow: false } };

export default async function MerchantProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { db, vendor } = await requireMerchant();
  const { data: privateData } = await db.rpc("get_owned_vendor_registration", { p_vendor_id: vendor.id }).maybeSingle();
  const registration = privateData as { commercial_register?: string | null; tax_number?: string | null } | null;
  const params = await searchParams;
  const fields = [
    ["اسم المتجر", "business_name", vendor.business_name, true],
    ["اسم المالك", "owner_name", vendor.owner_name, false],
    ["هاتف التواصل", "phone", vendor.phone, true],
    ["البريد الإلكتروني", "email", vendor.email, true],
    ["السجل التجاري", "commercial_register", registration?.commercial_register, false],
    ["الرقم الضريبي", "tax_number", registration?.tax_number, false],
    ["عنوان المتجر", "store_address", vendor.store_address, true],
  ] as const;
  return <><h1 className="text-2xl font-black">ملف التاجر</h1><p className="mt-2 text-sm text-[var(--muted)]">بيانات الحساب والمتجر المرتبط به.</p>{params.saved ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ التغييرات.</p> : null}{params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر الحفظ. تحقق من البيانات.</p> : null}<form action={saveStoreSettings} className="mt-5 grid gap-4 rounded-2xl border border-[var(--line)] p-5 sm:grid-cols-2">{fields.map(([label, name, value, required]) => <label key={name} className="grid gap-1.5 text-sm font-bold">{label}<input name={name} type={name === "email" ? "email" : "text"} defaultValue={value || ""} required={required} maxLength={name === "store_address" ? 240 : 160} className="min-w-0 rounded-xl border border-[var(--line)] px-3 py-3 font-normal" /></label>)}<ImageUploadField name="logo_url" label="شعار المتجر" purpose="store-logo" defaultValue={vendor.logo_url || ""} /><ImageUploadField name="banner_url" label="غلاف المتجر" purpose="store-cover" defaultValue={vendor.banner_url || ""} /><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white sm:col-span-2">حفظ الملف</button></form></>;
}
