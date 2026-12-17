"use client";

import Image from "next/image";
import { useState } from "react";

type ImageUploadPurpose = "store-logo" | "store-cover" | "banner" | "notification" | "payment-qr";

export function ImageUploadField({
  name,
  label,
  purpose,
  defaultValue = "",
  required = false,
  disabled = false,
  fieldId,
  hint,
  onBusyChange,
  clearName,
}: {
  name: string;
  label: string;
  purpose: ImageUploadPurpose;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  fieldId?: string;
  hint?: string;
  onBusyChange?: (busy: boolean) => void;
  clearName?: string;
}) {
  const [url, setUrl] = useState(defaultValue);
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sizeReport, setSizeReport] = useState("");
  const inputId = fieldId || `${name}-file`;

  async function upload(file: File) {
    setBusy(true);
    onBusyChange?.(true);
    setMessage("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("purpose", purpose);
      const response = await fetch("/api/media/upload", { method: "POST", body });
      const result = await response.json() as { url?: string; originalBytes?: number; storedBytes?: number };
      if (!response.ok || !result.url) throw new Error("upload_failed");
      setUrl(result.url);
      setRemoved(false);
      if (result.originalBytes && result.storedBytes !== undefined) {
        const format = (bytes: number) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
        setSizeReport(`الحجم قبل التحسين ${format(result.originalBytes)}، وبعده ${format(result.storedBytes)}${result.storedBytes < result.originalBytes ? ` (توفير ${Math.round((1 - result.storedBytes / result.originalBytes) * 100)}٪)` : " (لم يزد الحجم)"}.`);
      }
    } catch {
      setMessage("تعذر رفع الصورة. استخدم PNG أو JPEG أو WebP بحجم لا يتجاوز 8 ميغابايت.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return <div className="grid gap-2 text-sm font-bold">
    <label htmlFor={inputId}>{label}</label>
    <input id={inputId} type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || disabled} required={required && !url}
      onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void upload(file); }}
      className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal" />
    <input type="hidden" name={name} value={url} />
    {clearName ? <input type="hidden" name={clearName} value={removed ? "true" : "false"}/> : null}
    {hint ? <span className="text-xs font-normal text-[var(--muted)]">{hint}</span> : null}
    {busy ? <span role="status" className="text-xs text-[var(--muted)]">جارٍ رفع الصورة والتحقق منها…</span> : null}
    {message ? <span role="alert" className="text-xs font-normal text-red-700">{message}</span> : null}
    {sizeReport ? <span role="status" className="text-xs font-normal text-[var(--muted)]">{sizeReport}</span> : null}
    {url ? <div className="flex items-center gap-3">
      <Image src={url} alt={`معاينة ${label}`} width={96} height={72} unoptimized className="h-[72px] w-24 rounded-lg border border-[var(--line)] object-cover" />
      <button type="button" disabled={disabled} onClick={() => { setUrl(""); setRemoved(true); }} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs disabled:opacity-50">إزالة الصورة</button>
    </div> : null}
  </div>;
}
