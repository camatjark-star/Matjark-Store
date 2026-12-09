"use client";
import { Printer } from "lucide-react";
export function PrintInvoiceButton() {
  return <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-sm font-bold text-white"><Printer size={17} />طباعة أو حفظ PDF</button>;
}
