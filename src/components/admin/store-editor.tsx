"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { updateAdminStore } from "@/app/actions";
import { displayText } from "@/lib/localization";
import type { Category } from "@/lib/marketplace";

type Store = { id: string; owner_id: string; business_name: string; slug: string; phone: string; email: string; store_address: string; logo_url: string | null; banner_url: string | null; description: unknown; is_open: boolean };
type Owner = { id: string; full_name: string | null; email: string };
function descriptionOf(value: unknown) { if (typeof value === "string") return displayText(value); if (value && typeof value === "object") return displayText(String((value as Record<string, unknown>).ar || (value as Record<string, unknown>).en || "")); return ""; }

export function StoreEditor({ store, categories, selected, owners = [], canTransfer = false }: { store: Store; categories: Category[]; selected: string[]; owners?: Owner[]; canTransfer?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget); const db = createClient(); const bucket = db.storage.from("store-media"); const uploaded: string[] = [];
    try {
      for (const key of ["logo_file", "banner_file"]) {
        const file = data.get(key);
        data.delete(key);
        if (!(file instanceof File) || !file.size) continue;
        if (file.size > 8 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("image");
        const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = `admin/stores/${store.id}/${crypto.randomUUID()}.${extension}`;
        const { error } = await bucket.upload(path, file, { contentType: file.type });
        if (error) throw error;
        uploaded.push(path);
        data.set(key === "logo_file" ? "logo_url" : "banner_url", bucket.getPublicUrl(path).data.publicUrl);
      }
      const saved = await updateAdminStore(data);
      if (!saved) throw new Error("save");
      router.refresh(); setMessage("تم حفظ بيانات المتجر.");
    } catch (error) {
      if (uploaded.length) await bucket.remove(uploaded).catch(() => undefined);
      setMessage(error instanceof Error && error.message === "image" ? "تحقق من نوع الصورة وحجمها (8 ميغابايت كحد أقصى)." : "تعذر الحفظ. تحقق من الأقسام، أو صلاحية نقل الملكية، أو ارتباط الحساب بمتجر آخر.");
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-5 grid gap-4 rounded-2xl border border-[var(--line)] p-5 sm:grid-cols-2">
    <input type="hidden" name="vendor_id" value={store.id}/>
    <label className="grid gap-1 text-sm font-bold">اسم المتجر<input name="business_name" required maxLength={120} defaultValue={displayText(store.business_name)} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1 text-sm font-bold">الرابط المختصر<input name="slug" required pattern="[a-zA-Z0-9\-]+" defaultValue={store.slug} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1 text-sm font-bold">الهاتف<input name="phone" required defaultValue={store.phone} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1 text-sm font-bold">البريد الإلكتروني<input name="email" type="email" required defaultValue={store.email} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1 text-sm font-bold sm:col-span-2">العنوان<input name="store_address" required defaultValue={store.store_address} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1 text-sm font-bold sm:col-span-2">وصف المتجر<textarea name="description" rows={4} maxLength={2000} defaultValue={descriptionOf(store.description)} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    {canTransfer ? <label className="grid gap-1 text-sm font-bold sm:col-span-2">مالك المتجر<select name="owner_id" defaultValue={store.owner_id} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal">{owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.full_name || owner.email} · {owner.email}</option>)}</select><span className="text-xs font-normal text-[var(--muted)]">نقل الملكية محصور بمالك التطبيق. يجب ألا يملك الحساب متجراً آخر.</span></label> : null}
    <div className="grid gap-3 sm:col-span-2"><p className="text-sm font-bold">الأقسام الرئيسية المرتبطة بالمتجر</p>{categories.map((category) => <label key={category.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="category_ids" value={category.id} defaultChecked={selected.includes(category.id)}/>{typeof category.name === "string" ? displayText(category.name) : displayText(category.name?.ar || category.name?.en)}</label>)}</div>
    <label className="grid gap-1 text-sm font-bold">شعار المتجر<input name="logo_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/><input type="hidden" name="logo_url" value={store.logo_url || ""}/></label>
    <label className="grid gap-1 text-sm font-bold">غلاف المتجر<input name="banner_file" type="file" accept="image/png,image/jpeg,image/webp" className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/><input type="hidden" name="banner_url" value={store.banner_url || ""}/></label>
    <label className="flex items-center gap-2 text-sm font-bold sm:col-span-2"><input type="checkbox" name="is_open" defaultChecked={store.is_open}/>المتجر مفتوح للعملاء</label>
    <button disabled={busy} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-60 sm:col-span-2">{busy ? "جارٍ الحفظ..." : "حفظ بيانات المتجر"}</button>{message ? <p role="status" className="text-sm sm:col-span-2">{message}</p> : null}
  </form>;
}
