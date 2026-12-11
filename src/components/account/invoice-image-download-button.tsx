"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toPng } from "html-to-image";

export function InvoiceImageDownloadButton({ targetId, invoiceNumber }: { targetId: string; invoiceNumber: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function downloadInvoiceImage() {
    const invoice = document.getElementById(targetId);
    if (!invoice) {
      setError("تعذر العثور على الفاتورة لتصديرها.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await document.fonts.ready;
      const image = await toPng(invoice, {
        backgroundColor: "#ffffff",
        cacheBust: true,
        pixelRatio: 2,
      });
      const link = document.createElement("a");
      link.download = `invoice-${invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "-")}.png`;
      link.href = image;
      link.click();
    } catch (cause) {
      console.error("invoice_image_export_failed", cause);
      setError("تعذر إنشاء صورة الفاتورة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={downloadInvoiceImage}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-70"
      >
        <Download size={16} aria-hidden="true" />
        {busy ? "جارٍ تجهيز الصورة…" : "تحميل صورة الفاتورة"}
      </button>
      {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
