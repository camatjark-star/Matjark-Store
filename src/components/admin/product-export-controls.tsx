"use client";

import { useState } from "react";
import { Download } from "lucide-react";

export function AdminProductExportControls({ stores, products }: { stores: { id: string; business_name: string }[]; products: { id: string; name: unknown; vendor_id: string; storeName: string }[] }) {
  const [vendor, setVendor] = useState("");
  const [all, setAll] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const scoped = products.filter((product) => product.vendor_id === vendor);

  return <form action="/api/admin/products/export" method="get" className="mt-4 grid gap-3" dir="rtl">
    <label className="grid gap-1.5 text-xs font-bold">نطاق التصدير
      <select name="vendor_id" aria-label="اختيار متجر للتصدير" className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 text-sm" value={vendor} disabled={all} onChange={(event) => { setVendor(event.target.value); setSelected([]); }}>
        <option value="">اختر متجراً</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.business_name}</option>)}
      </select>
    </label>
    <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-sm"><input type="checkbox" name="all" value="true" checked={all} onChange={(event) => { setAll(event.target.checked); setSelected([]); }} />تصدير منتجات جميع المتاجر</label>
    {!all && vendor && scoped.length ? <details className="rounded-xl border border-[var(--line)] p-3"><summary className="cursor-pointer text-sm font-bold">اختيار منتجات محددة ({selected.length})</summary><div className="mt-3 grid max-h-48 gap-2 overflow-auto">{scoped.map((product) => {
      const name = product.name && typeof product.name === "object" ? String((product.name as Record<string, unknown>).ar ?? (product.name as Record<string, unknown>).en ?? "منتج") : String(product.name ?? "منتج");
      return <label key={product.id} className="flex items-start gap-2 text-xs"><input type="checkbox" checked={selected.includes(product.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, product.id] : selected.filter((id) => id !== product.id))} /><span className="min-w-0"><span className="block font-bold">{name}</span><span className="text-[var(--muted)]">{product.storeName}</span></span></label>;
    })}</div></details> : null}
    {selected.length ? <input type="hidden" name="ids" value={selected.join(",")} /> : null}
    <label className="grid gap-1.5 text-xs font-bold">صيغة الملف
      <select name="format" className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 text-sm" defaultValue="xlsx"><option value="xlsx">Excel (XLSX)</option><option value="pdf">PDF</option><option value="csv">CSV</option></select>
    </label>
    <button type="submit" disabled={!all && !vendor} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-4 text-sm font-bold text-white disabled:opacity-50"><Download size={16} />تنزيل المنتجات</button>
    <p className="text-xs leading-5 text-[var(--muted)]">يشمل الملف جميع المنتجات ضمن النطاق المختار، حتى المنتجات خارج صفحات قائمة الإدارة.</p>
  </form>;
}
