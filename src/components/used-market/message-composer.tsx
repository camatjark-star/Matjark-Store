"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Send } from "lucide-react";
import { t } from "@/i18n";

export function MessageComposer({ inquiryId }: { inquiryId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch(`/api/used-market/inquiries/${inquiryId}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: form.get("message") }) });
      if (!response.ok) throw new Error("send");
      formRef.current?.reset();
      router.refresh();
    } catch { setError(t("errors.operationFailed")); }
    finally { setBusy(false); }
  }
  return <form ref={formRef} onSubmit={submit} className="grid gap-2 border-t border-[var(--line)] p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
    <label className="sr-only" htmlFor="market-message">{t("usedMarket.inquiryMessage")}</label><textarea id="market-message" name="message" required maxLength={2000} rows={2} placeholder={t("usedMarket.inquiryMessage")} className="min-h-12 resize-y rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm" />
    <button disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}{t("usedMarket.sendMessage")}</button>
    {error ? <p role="alert" className="text-xs text-red-700 sm:col-span-2">{error}</p> : null}
  </form>;
}
