"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { submitDriverApplication } from "@/app/actions";

const documentTypes = [
  { key: "profile_photo", label: "صورة شخصية حديثة", accept: "image/jpeg,image/png,image/webp" },
  { key: "national_id", label: "بطاقة الرقم القومي", accept: "image/jpeg,image/png,image/webp,application/pdf" },
  { key: "driving_license", label: "رخصة القيادة", accept: "image/jpeg,image/png,image/webp,application/pdf" },
  { key: "vehicle_license", label: "رخصة المركبة", accept: "image/jpeg,image/png,image/webp,application/pdf" },
] as const;

type Props = { userId: string; email: string; applicationId?: string; initial?: { full_name: string; phone: string; governorate: string; district: string; home_address: string; vehicle_type: string; vehicle_model: string; plate_number: string; work_areas: string[] } };

export function DriverApplicationForm({ userId, email, applicationId: initialApplicationId, initial }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [applicationId] = useState(initialApplicationId || "");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    setBusy(true);
    setMessage("");
    const form = new FormData(formElement);
    const client = createClient();
    const documents: Array<{ document_type: string; storage_path: string; content_type: string; file_size_bytes: number }> = [];
    const uploadedPaths: string[] = [];
    try {
      const selectedFiles = documentTypes.map((item) => {
        const input = formElement.elements.namedItem(item.key);
        const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
        if (!file || file.size < 1 || file.size > 8 * 1024 * 1024 || !item.accept.split(",").includes(file.type)) {
          throw new Error(`invalid:${item.label}`);
        }
        const extension = file.name.split(".").at(-1)?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const path = `${userId}/${applicationId}/${item.key}-${crypto.randomUUID()}.${extension}`;
        return { item, file, path };
      });
      const results = await Promise.all(selectedFiles.map(async ({ item, file, path }) => {
        uploadedPaths.push(path);
        const { error } = await client.storage.from("driver-documents").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        return { document_type: item.key, storage_path: path, content_type: file.type, file_size_bytes: file.size };
      }));
      documents.push(...results);
      uploadedPaths.push(...results.map((document) => document.storage_path));
      form.set("application_id", applicationId);
      form.set("email", email);
      form.set("documents", JSON.stringify(documents));
      const result = await submitDriverApplication(form);
      if (!result.ok) throw new Error(result.reason);
      router.push("/driver/register?submitted=1");
      router.refresh();
    } catch (error) {
      if (uploadedPaths.length) await client.storage.from("driver-documents").remove(uploadedPaths).catch(() => undefined);
      const reason = error instanceof Error ? error.message : "";
      setMessage(reason === "duplicate" ? "يوجد طلب فعال بهذا الرقم أو الحساب بالفعل." : reason === "invalid" ? "راجع البيانات المدخلة وحاول مرة أخرى." : "تعذر رفع المستندات أو إرسال الطلب. تحقق من الاتصال ثم أعد المحاولة.");
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="grid gap-4" dir="rtl">
    <input type="hidden" name="application_id" value={applicationId} />
    <input type="hidden" name="email" value={email} />
    <input type="hidden" name="documents" value="[]" />
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="الاسم بالكامل" name="full_name" defaultValue={initial?.full_name} required maxLength={100} autoComplete="name" />
      <Field label="رقم الهاتف" name="phone" defaultValue={initial?.phone} required maxLength={30} type="tel" autoComplete="tel" />
      <Field label="المحافظة" name="governorate" defaultValue={initial?.governorate} required maxLength={100} />
      <Field label="المنطقة أو الحي" name="district" defaultValue={initial?.district} required maxLength={100} />
      <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">عنوان السكن<input name="home_address" required minLength={5} maxLength={400} defaultValue={initial?.home_address} autoComplete="street-address" className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 font-normal" /></label>
      <label className="grid gap-1.5 text-sm font-bold">نوع المركبة<select name="vehicle_type" required defaultValue={initial?.vehicle_type || "motorcycle"} className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 font-normal"><option value="motorcycle">دراجة نارية</option><option value="car">سيارة</option><option value="van">سيارة نقل</option><option value="bicycle">دراجة</option><option value="other">أخرى</option></select></label>
      <Field label="موديل المركبة" name="vehicle_model" defaultValue={initial?.vehicle_model} required maxLength={100} />
      <Field label="رقم اللوحة" name="plate_number" defaultValue={initial?.plate_number} required maxLength={40} />
      <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">مناطق العمل (افصل بينها بفاصلة)<textarea name="work_areas" required defaultValue={initial?.work_areas.join("، ")} maxLength={2000} className="min-h-20 rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 font-normal" placeholder="المدينة أو المنطقة التي تغطيها" /></label>
    </div>
    <section className="grid gap-3 rounded-2xl bg-[var(--surface)] p-4"><h2 className="font-extrabold">المستندات المطلوبة — ملفات خاصة لا تظهر للعامة</h2>{documentTypes.map((item) => <label key={item.key} className="grid gap-1 text-sm font-bold">{item.label}<input name={item.key} type="file" accept={item.accept} required className="min-h-11 rounded-lg border border-[var(--line)] bg-white p-2 font-normal" /><span className="text-xs font-normal text-[var(--muted)]">حتى 8 ميجابايت</span></label>)}</section>
    <label className="flex items-start gap-2 text-sm leading-6"><input name="terms" type="checkbox" required className="mt-1" /><span>أوافق على مراجعة بياناتي واستخدامها لإدارة طلب الانضمام كسائق.</span></label>
    {message ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{message}</p> : null}
    <button disabled={busy} className="min-h-12 rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white disabled:opacity-60">{busy ? "جارٍ رفع المستندات وإرسال الطلب…" : initialApplicationId ? "إرسال المعلومات المطلوبة" : "إرسال طلب الانضمام"}</button>
  </form>;
}

function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="grid gap-1.5 text-sm font-bold">{label}<input name={name} className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 font-normal" {...props} /></label>;
}
