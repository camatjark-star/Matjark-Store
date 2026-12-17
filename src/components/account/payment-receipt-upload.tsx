"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/browser";

const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadPaymentReceiptFile(file: File, orderId: string, paymentId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!ACCEPTED_TYPES.has(file.type)) return { ok: false, message: "ارفع صورة بصيغة JPG أو PNG أو WebP." };
  if (file.size < 1 || file.size > MAX_BYTES) return { ok: false, message: "يجب ألا يتجاوز حجم الصورة 5 ميجابايت." };

  const db = createClient();
  const path = `${orderId}/${paymentId}.receipt`;
  const { error: uploadError } = await db.storage.from("payment-receipts").upload(path, file, {
    cacheControl: "300",
    contentType: file.type,
    upsert: true,
  });
  if (uploadError) return { ok: false, message: "تعذر رفع الإيصال. تحقق من اتصالك ثم أعد المحاولة." };

  const { error } = await db.rpc("submit_payment_receipt", { p_order_id: orderId, p_storage_path: path });
  if (error) return { ok: false, message: "تم رفع الصورة لكن تعذر تسجيلها للطلب. أعد المحاولة أو تواصل مع الدعم." };
  return { ok: true };
}

export function PaymentReceiptUpload({
  orderId,
  paymentId,
  method,
  status,
  receiptUrl,
}: {
  orderId: string;
  paymentId: string;
  method: string;
  status: string;
  receiptUrl: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (!["vodafone_cash", "instapay"].includes(method) || !["pending", "failed"].includes(status)) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const form = event.currentTarget;
    const input = form.elements.namedItem("receipt") as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) { setMessage("اختر صورة الإيصال أولاً."); return; }

    setBusy(true);
    try {
      const result = await uploadPaymentReceiptFile(file, orderId, paymentId);
      if (!result.ok) { setMessage(result.message); return; }
      setMessage("تم إرسال الإيصال للمراجعة بنجاح.");
      form.reset();
      router.refresh();
    } catch {
      setMessage("تعذر إرسال الإيصال بسبب خطأ مؤقت. أعد المحاولة بعد قليل.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="mt-5 rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
    <h2 className="font-extrabold">إيصال التحويل</h2>
    <p className="mt-1 text-sm leading-6 text-[var(--muted)]">حوّل قيمة الطلب عبر وسيلة الدفع المختارة ثم ارفع صورة واضحة للإيصال. تُرسل الصورة بشكل خاص إلى فريق مراجعة المدفوعات.</p>
    {receiptUrl ? <a href={receiptUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[var(--brand-orange)]">
      <Image src={receiptUrl} alt="معاينة إيصال التحويل" width={52} height={52} unoptimized className="h-13 w-13 rounded-lg border border-orange-200 object-cover" />
      معاينة الإيصال المرسل
    </a> : null}
    <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <label className="grid gap-1.5 text-sm font-bold">{receiptUrl ? "استبدال صورة الإيصال" : "صورة الإيصال"}
        <input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" required disabled={busy} className="min-w-0 rounded-xl border border-orange-200 bg-white p-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-[var(--surface)] file:px-3 file:py-2" />
        <span className="text-xs font-normal text-[var(--muted)]">JPG أو PNG أو WebP، بحد أقصى 5 ميجابايت.</span>
      </label>
      <button type="submit" disabled={busy} className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-sm font-extrabold text-white disabled:opacity-60">{busy ? "جارٍ إرسال الإيصال…" : "إرسال للمراجعة"}</button>
    </form>
    {message ? <p role="status" aria-live="polite" className="mt-3 text-sm font-bold text-[var(--ink)]">{message}</p> : null}
  </section>;
}
