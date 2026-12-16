"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteCategory, saveCategory, setCategoryStatus, updateCategory } from "@/app/actions";
import { createClient } from "@/lib/supabase/browser";
import { displayText } from "@/lib/localization";
import { INVENTORY_MODE_DESCRIPTIONS, INVENTORY_MODE_LABELS, type InventoryMode } from "@/lib/inventory";

type CategoryRow = { id: string; name: unknown; slug: string; image_url: string | null; sort_order: number; is_active: boolean; description?: unknown; default_inventory_mode?: InventoryMode };
function nameOf(value: unknown) { if (typeof value === "string") return displayText(value); if (value && typeof value === "object") { const row=value as Record<string,unknown>; return displayText(String(row.ar||row.en||"")); } return ""; }

export function CategoryEditor({ category }: { category?: CategoryRow }) {
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const router=useRouter();
  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form=new FormData(event.currentTarget); const file=form.get("image_file"); setBusy(true);setMessage("");
    try {
      if(file instanceof File&&file.size){if(file.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw new Error("invalid");const db=createClient();const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";const path=`admin/categories/${crypto.randomUUID()}.${ext}`;const{error}=await db.storage.from("store-media").upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;form.set("image_url",db.storage.from("store-media").getPublicUrl(path).data.publicUrl);}
      form.delete("image_file");
      const ok=category?await updateCategory(form):await saveCategory(form);if(!ok)throw new Error("save");router.refresh();if(!category)event.currentTarget.reset();
    } catch { setMessage("تعذر حفظ القسم. تحقق من الصورة والبيانات وحاول مجدداً."); } finally {setBusy(false);}
  }
  return <form onSubmit={submit} className="grid gap-3 rounded-xl border border-[var(--line)] bg-white p-3 sm:grid-cols-2"><input type="hidden" name="category_id" value={category?.id||""}/><input type="hidden" name="image_url" value={category?.image_url||""}/><label className="grid gap-1 text-xs font-bold">اسم القسم<input name="name" required maxLength={100} defaultValue={nameOf(category?.name)} className="rounded-lg border border-[var(--line)] px-3 py-2.5 text-sm font-normal"/></label><label className="grid gap-1 text-xs font-bold">ترتيب العرض<input name="sort_order" type="number" step="1" defaultValue={category?.sort_order??0} className="rounded-lg border border-[var(--line)] px-3 py-2.5 text-sm font-normal"/></label><label className="grid gap-1 text-xs font-bold sm:col-span-2">نمط المخزون الافتراضي للمتاجر<select name="default_inventory_mode" defaultValue={category?.default_inventory_mode||""} className="rounded-lg border border-[var(--line)] px-3 py-2.5 text-sm font-normal"><option value="">تلقائي حسب طبيعة النشاط</option>{Object.entries(INVENTORY_MODE_LABELS).map(([mode,label])=><option key={mode} value={mode}>{label}</option>)}</select><span className="text-xs font-normal text-[var(--muted)]">{category?.default_inventory_mode ? INVENTORY_MODE_DESCRIPTIONS[category.default_inventory_mode] : "يُحدّد تلقائياً من اسم وتصنيف القسم؛ النشاط غير المعروف يبدأ بمخزون فعلي."}</span></label><label className="grid gap-1 text-xs font-bold sm:col-span-2">صورة القسم (PNG، JPG، WebP — حتى 5MB)<input name="image_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-normal"/></label><label className="grid gap-1 text-xs font-bold sm:col-span-2">وصف القسم<textarea name="description" maxLength={1000} defaultValue={typeof category?.description==="string"?category.description:category?.description&&typeof category.description==="object"?String((category.description as Record<string,unknown>).ar||(category.description as Record<string,unknown>).en||""):""} rows={3} className="rounded-lg border border-[var(--line)] px-3 py-2.5 text-sm font-normal"/></label><button disabled={busy} className="rounded-lg bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2">{busy?"جارٍ الحفظ…":category?"حفظ تعديلات القسم":"إضافة القسم"}</button>{message?<p role="alert" className="text-xs text-red-700 sm:col-span-2">{message}</p>:null}</form>;
}

export function CategoryActions({ category }: { category: CategoryRow }) {
  return <div className="flex flex-wrap items-center gap-2"><form action={setCategoryStatus}><input type="hidden" name="category_id" value={category.id}/><button name="is_active" value={category.is_active?"false":"true"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{category.is_active?"إيقاف الظهور":"إعادة التفعيل"}</button></form><form action={deleteCategory} onSubmit={(event)=>{if(!window.confirm("حذف القسم؟ إذا كان مرتبطاً بمتاجر أو منتجات فسيتم أرشفته بدلاً من حذف العلاقات."))event.preventDefault();}}><input type="hidden" name="category_id" value={category.id}/><button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">حذف / أرشفة</button></form></div>;
}
