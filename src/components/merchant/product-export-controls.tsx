'use client';
import { useState } from 'react';
export function ProductExportControls({products,categories}:{products:{id:string;name:unknown}[];categories:{id:string;name:unknown}[]}){
 const [selected,setSelected]=useState<string[]>([]);const [category,setCategory]=useState('');const [available,setAvailable]=useState('');const [stock,setStock]=useState('');
 const label=(v:unknown)=>v&&typeof v==='object'?String((v as Record<string,unknown>).ar??(v as Record<string,unknown>).en??''):String(v??'');
 function download(format:string){const q=new URLSearchParams({format});if(selected.length)q.set('ids',selected.join(','));if(category)q.set('category',category);if(available)q.set('available',available);if(stock)q.set('stock',stock);const link=document.createElement('a');link.href=`/api/products/export?${q}`;link.download='';link.click();}
 return <section className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-3 sm:p-4" dir="rtl">
  <h2 className="font-extrabold">تصفية وتصدير المنتجات</h2>
  <div className="mt-3 grid gap-2 sm:grid-cols-3">
   <label className="grid gap-1 text-xs font-bold text-[var(--muted)]">التصنيف<select aria-label="تصفية التصنيف" className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 text-sm text-[var(--ink)]" value={category} onChange={(e)=>setCategory(e.target.value)}><option value="">كل التصنيفات</option>{categories.map(c=><option key={c.id} value={c.id}>{label(c.name)}</option>)}</select></label>
   <label className="grid gap-1 text-xs font-bold text-[var(--muted)]">الحالة<select aria-label="تصفية التوفر" className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 text-sm text-[var(--ink)]" value={available} onChange={(e)=>setAvailable(e.target.value)}><option value="">كل الحالات</option><option value="true">متاح</option><option value="false">غير متاح</option></select></label>
   <label className="grid gap-1 text-xs font-bold text-[var(--muted)]">المخزون<select aria-label="تصفية المخزون" className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 text-sm text-[var(--ink)]" value={stock} onChange={(e)=>setStock(e.target.value)}><option value="">كل المخزون</option><option value="out">نفد</option><option value="low">منخفض (1–5)</option><option value="in">متوفر</option></select></label>
  </div>
  <details className="mt-3 rounded-xl border border-[var(--line)] px-3 py-2"><summary className="cursor-pointer text-sm font-bold">اختيار منتجات بعينها ({selected.length})</summary><div className="mt-2 grid max-h-52 gap-1 overflow-auto">{products.map((p)=><label key={p.id} className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm hover:bg-[var(--surface)]"><input className="h-4 w-4" type="checkbox" checked={selected.includes(p.id)} onChange={(e)=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/>{label(p.name)}</label>)}</div></details>
  <div className="mt-3 grid grid-cols-3 gap-2">{['pdf','xlsx','csv'].map((f)=><button type="button" key={f} onClick={()=>download(f)} className="min-h-11 rounded-xl border border-[var(--line)] px-2 text-xs font-bold hover:bg-[var(--surface)]">تنزيل {f.toUpperCase()}</button>)}</div>
 </section>
}
