"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type OrderOption = { id: string; order_number: string };

export function SupportTicketCreateForm({ orders }: { orders: OrderOption[] }) {
  const router = useRouter();
  const busyRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("orders");
  const [orderId, setOrderId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  function editDraft(update: () => void) {
    if (busyRef.current) return;
    idempotencyKeyRef.current = null;
    setError("");
    setSent(false);
    update();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    const form = event.currentTarget;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const idempotencyKey = idempotencyKeyRef.current ?? crypto.randomUUID();
    idempotencyKeyRef.current = idempotencyKey;
    try {
      const payload = new FormData(form);
      payload.set("idempotency_key", idempotencyKey);
      const response = await fetch("/api/support/tickets", { method: "POST", body: payload });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error === "idempotency_conflict"
          ? "تغيّر محتوى التذكرة. أرسلها كمحاولة جديدة."
          : "تعذر تأكيد إرسال التذكرة. احتفظنا بالمحتوى؛ أعد المحاولة بأمان.");
      }
      idempotencyKeyRef.current = null;
      setSubject("");
      setCategory("orders");
      setOrderId("");
      setMessage("");
      setSent(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إرسال التذكرة. أعد المحاولة بأمان.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-5 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2">
    <h2 className="font-extrabold sm:col-span-2">إنشاء تذكرة جديدة</h2>
    <input name="subject" value={subject} onChange={(event) => editDraft(() => setSubject(event.currentTarget.value))} required minLength={3} maxLength={160} placeholder="عنوان الطلب" disabled={busy} className="rounded-xl border p-3 sm:col-span-2" />
    <select name="category" value={category} onChange={(event) => editDraft(() => setCategory(event.currentTarget.value))} disabled={busy} className="rounded-xl border p-3">{[["orders", "الطلبات"], ["products", "المنتجات"], ["payments", "المدفوعات"], ["settlements", "التسويات"], ["shipping", "التوصيل"], ["account", "الحساب"], ["other", "أخرى"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    <select name="order_id" value={orderId} onChange={(event) => editDraft(() => setOrderId(event.currentTarget.value))} disabled={busy} className="rounded-xl border p-3"><option value="">بدون طلب مرتبط</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.order_number}</option>)}</select>
    <textarea name="message" value={message} onChange={(event) => editDraft(() => setMessage(event.currentTarget.value))} required maxLength={5000} placeholder="اشرح المشكلة" disabled={busy} className="min-h-28 rounded-xl border p-3 sm:col-span-2" />
    <button type="submit" disabled={busy} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-60 sm:col-span-2">{busy ? "جارٍ إرسال التذكرة…" : "إرسال للدعم"}</button>
    {sent ? <p role="status" className="text-sm text-green-800 sm:col-span-2">تم تأكيد إرسال التذكرة.</p> : null}
    {error ? <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p> : null}
  </form>;
}
