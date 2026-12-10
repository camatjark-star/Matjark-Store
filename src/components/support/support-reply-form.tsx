"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function SupportReplyForm({ ticketId, allowInternal = false }: { ticketId: string; allowInternal?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/support/attachments", { method: "POST", body: new FormData(form) });
      if (!response.ok) throw new Error(response.status === 415 ? "Unsupported file type." : response.status === 413 ? "Files must be 10 MB or smaller." : "Could not send your reply.");
      form.reset(); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not send your reply."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
    <input type="hidden" name="ticket_id" value={ticketId}/>
    {allowInternal?<label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="internal" value="true"/>Internal note (hidden from the requester)</label>:null}
    <textarea name="message" required maxLength={5000} placeholder="اكتب رداً" className="min-h-20 rounded-xl border p-3 sm:col-span-2" />
    <label className="text-xs text-[var(--muted)] sm:col-span-2">Optional attachment (JPEG, PNG, WebP, PDF, or TXT; max 10 MB)
      <input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,text/plain" className="mt-1 block w-full text-sm" />
    </label>
    <button disabled={busy} className="rounded-xl border px-4 py-2 font-bold disabled:opacity-50">{busy ? "Sending…" : "Send reply"}</button>
    {error ? <p role="alert" className="text-xs text-red-700 sm:col-span-2">{error}</p> : null}
  </form>;
}
