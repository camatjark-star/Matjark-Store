"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type StaffAssignee = { id: string; full_name: string | null };
type SupportStatus = { value: string; label: string };
type SupportPriority = { value: string; label: string };

export function SupportReplyForm({
  ticketId,
  allowInternal = false,
  statusOptions,
  priorityOptions,
  assignees = [],
  currentStatus,
  currentPriority,
  currentAssignee,
}: {
  ticketId: string;
  allowInternal?: boolean;
  statusOptions?: SupportStatus[];
  priorityOptions?: SupportPriority[];
  assignees?: StaffAssignee[];
  currentStatus?: string;
  currentPriority?: string;
  currentAssignee?: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const busyRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const router = useRouter();
  function beginNewOperation() {
    if (!busyRef.current) {
      idempotencyKeyRef.current = null;
      setSent(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    const form = event.currentTarget;
    busyRef.current = true;
    setBusy(true); setError("");
    const idempotencyKey = idempotencyKeyRef.current ?? crypto.randomUUID();
    idempotencyKeyRef.current = idempotencyKey;
    try {
      const payload = new FormData(form);
      payload.set("idempotency_key", idempotencyKey);
      const response = await fetch("/api/support/attachments", { method: "POST", body: payload });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        const message = response.status === 415
          ? "نوع الملف غير مدعوم."
          : response.status === 413
            ? "يجب ألا يتجاوز حجم الملف 10 ميغابايت."
            : result?.error === "idempotency_conflict"
              ? "تغيّر محتوى الإرسال. أرسل العملية كمحاولة جديدة."
              : "تعذر تأكيد الإرسال. احتفظنا بمحتوى الرسالة؛ أعد المحاولة بأمان.";
        throw new Error(message);
      }
      idempotencyKeyRef.current = null;
      form.reset();
      setSent(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إرسال ردك. أعد المحاولة بأمان.");
    }
    finally { busyRef.current = false; setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
    <input type="hidden" name="ticket_id" value={ticketId}/>
    {allowInternal?<label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="internal" value="true" disabled={busy} onChange={beginNewOperation}/>ملاحظة داخلية لا يراها مقدم الطلب</label>:null}
    <textarea name="message" required maxLength={5000} placeholder="اكتب رداً" disabled={busy} onChange={beginNewOperation} className="min-h-20 rounded-xl border p-3 sm:col-span-2" />
    {statusOptions?.length ? <>
      <select name="status" defaultValue={currentStatus} disabled={busy} onChange={beginNewOperation} className="rounded-xl border p-2">{statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
      <select name="priority" defaultValue={currentPriority} disabled={busy} onChange={beginNewOperation} className="rounded-xl border p-2">{priorityOptions?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
      <select name="assigned_to" defaultValue={currentAssignee ?? ""} disabled={busy} onChange={beginNewOperation} className="rounded-xl border p-2 sm:col-span-2"><option value="">غير معيّنة</option>{assignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.full_name || "موظف"}</option>)}</select>
    </> : null}
    <label className="text-xs text-[var(--muted)] sm:col-span-2">مرفق اختياري (JPEG أو PNG أو WebP أو PDF أو TXT؛ بحد أقصى 10 ميغابايت)
      <input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,text/plain" disabled={busy} onChange={beginNewOperation} className="mt-1 block w-full text-sm" />
    </label>
    <button disabled={busy} className="rounded-xl border px-4 py-2 font-bold disabled:opacity-50">{busy ? "جارٍ الإرسال…" : "إرسال الرد"}</button>
    {sent ? <p role="status" className="text-xs text-green-800 sm:col-span-2">تم تأكيد إرسال الرد.</p> : null}
    {error ? <p role="alert" className="text-xs text-red-700 sm:col-span-2">{error}</p> : null}
  </form>;
}
