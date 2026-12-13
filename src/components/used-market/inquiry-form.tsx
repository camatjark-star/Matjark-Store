"use client";

import { useState, type FormEvent } from "react";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, MessageCircle } from "lucide-react";
import { t } from "@/i18n";

export function InquiryForm({ listingId }: { listingId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const submitting = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const cleanMessage = message.trim();
    if (cleanMessage.length < 5) { setError(t("usedMarket.inquiryTooShort")); return; }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/used-market/inquiries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId, message: cleanMessage }) });
      const result = await response.json().catch(() => ({})) as { id?: string; error?: string };
      if (!response.ok || !result.id) {
        if (result.error === "too_short") setError(t("usedMarket.inquiryTooShort"));
        else if (result.error === "rate_limited") setError(t("usedMarket.inquiryRateLimited"));
        else if (result.error === "unavailable") setError(t("usedMarket.inquiryUnavailable"));
        else setError(t("usedMarket.inquiryFailed"));
        return;
      }
      router.push(`/used-market/inquiries/${result.id}`);
      router.refresh();
    } catch { setError(t("usedMarket.inquiryFailed")); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <form onSubmit={submit} aria-busy={busy} className="grid gap-3 rounded-2xl bg-[#f7faef] p-4">
    <div><label htmlFor={`inquiry-${listingId}`} className="grid gap-1 text-sm font-bold">{t("usedMarket.inquiryMessage")}<textarea id={`inquiry-${listingId}`} name="message" value={message} onChange={(event) => { setMessage(event.target.value); if (error) setError(""); }} required minLength={5} maxLength={2000} rows={4} placeholder={t("usedMarket.inquiryPlaceholder")} className="rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 font-normal" /></label><div className="mt-1 flex justify-between gap-2 text-[10px] text-[var(--muted)]"><span>{t("usedMarket.inquiryHelp")}</span><span dir="ltr">{message.length}/2000</span></div></div>
    {error ? <p role="alert" className="text-xs leading-5 text-red-700">{error}</p> : null}
    <button type="submit" disabled={busy || message.trim().length < 5} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 py-2 font-bold text-white disabled:opacity-60">{busy ? <><LoaderCircle size={17} className="animate-spin" />{t("usedMarket.sendingInquiry")}</> : <><MessageCircle size={17} />{t("usedMarket.startInquiry")}</>}</button>
  </form>;
}

export function ReportForm({ listingId }: { listingId: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/used-market/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId, reason: form.get("reason"), details: form.get("details") }) });
      if (!response.ok) throw new Error("report");
      setMessage(t("usedMarket.reportSent"));
      setOpen(false);
    } catch { setMessage(t("usedMarket.failedSave")); }
    finally { setBusy(false); }
  }
  return <div className="mt-5 border-t border-[var(--line)] pt-4">
    <button type="button" onClick={() => setOpen(!open)} className="text-xs font-bold text-[var(--muted)] underline">{t("usedMarket.report")}</button>
    {message ? <p role="status" className="mt-2 text-xs text-[var(--muted)]">{message}</p> : null}
    {open ? <form onSubmit={submit} className="mt-3 grid gap-2">
      <label className="grid gap-1 text-xs">{t("usedMarket.reportReason")}<select name="reason" required className="rounded-xl border border-[var(--line)] bg-white px-3 py-2"><option value="misleading">{t("usedMarket.reportMisleading")}</option><option value="prohibited">{t("usedMarket.reportProhibited")}</option><option value="scam">{t("usedMarket.reportScam")}</option><option value="duplicate">{t("usedMarket.reportDuplicate")}</option><option value="other">{t("usedMarket.reportOther")}</option></select></label>
      <textarea name="details" maxLength={1500} placeholder={t("usedMarket.reportDetails")} rows={2} className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs" />
      <button disabled={busy} className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-bold">{t("common.confirm")}</button>
    </form> : null}
  </div>;
}
