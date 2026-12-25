"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { saveDriverDeliveryProof } from "@/app/actions";

const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function DriverDeliveryProofUpload({ orderId, driverId, saved }: { orderId: string; driverId: string; saved: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    const extension = EXTENSIONS[file.type];
    if (!extension || file.size < 1 || file.size > MAX_BYTES) {
      setMessage("اختر صورة JPEG أو PNG أو WebP لا تتجاوز 5 ميغابايت.");
      return;
    }
    if (saved) {
      setMessage("تم تسجيل صورة إثبات لهذا الطلب بالفعل.");
      return;
    }
    setPending(true);
    setMessage("");
    const path = `${orderId}/${driverId}/${crypto.randomUUID()}.${extension}`;
    const client = createClient();
    const { error: uploadError } = await client.storage.from("driver-delivery-proofs").upload(path, file, {
      contentType: file.type,
      upsert: false,
      cacheControl: "0",
    });
    if (uploadError) {
      console.error("Delivery proof upload failed", { code: uploadError.name });
      setMessage("تعذر رفع الصورة. تحقق من الاتصال وصلاحية الصورة ثم أعد المحاولة.");
      setPending(false);
      return;
    }

    const result = await saveDriverDeliveryProof(orderId, path);
    if (!result.ok) {
      const { error: cleanupError } = await client.storage.from("driver-delivery-proofs").remove([path]);
      if (cleanupError) console.error("Could not remove unreferenced delivery proof", { code: cleanupError.name });
      setMessage(result.message);
      setPending(false);
      return;
    }
    setMessage(result.message);
    setPending(false);
    router.refresh();
  }

  return <section className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-4" aria-labelledby={`delivery-proof-${orderId}`}>
    <h2 id={`delivery-proof-${orderId}`} className="font-extrabold">إثبات التسليم</h2>
    <p className="mt-1 text-sm leading-6 text-[var(--muted)]">الصورة اختيارية. صوّر الطلب أو مكان التسليم فقط، وتجنب تصوير الوجوه أو الأشخاص دون حاجة.</p>
    {saved ? <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">تم حفظ إثبات التسليم لهذا الطلب.</p> : <label className={`mt-3 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-bold text-white ${pending ? "bg-gray-400" : "bg-[var(--brand-orange)]"}`}>
      <span>{pending ? "جارٍ رفع الصورة وحفظها…" : "التقاط أو اختيار صورة"}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={pending} onChange={(event) => void upload(event.currentTarget.files?.[0])} className="sr-only" />
    </label>}
    {message ? <p role="status" className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-sm leading-6">{message}</p> : null}
  </section>;
}
