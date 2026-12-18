"use client";
import Image from "next/image";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { saveMerchantProduct } from "@/app/actions";
import { displayText } from "@/lib/localization";
import { uploadImageFile } from "@/lib/media/upload-image-client";
import type { Category } from "@/lib/marketplace";
import { tracksInventory, type InventoryMode } from "@/lib/inventory";
import { PriceOptionsEditor } from "@/components/products/price-options-editor";
import type { ProductPriceOption } from "@/lib/product-price-options";

type Item = { id: string; name: Record<string, string>; description: Record<string, string>; price: number; discount_price: number | null; stock_quantity: number; category_id: string | null; images: unknown; is_available: boolean; sku?: string | null; barcode?: string | null; specifications?: unknown };
type InternalCategory = { id: string; name: string | Record<string, string> };
type Spec = Record<string, string>;
function parseSpecs(value: unknown): Spec { return value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter((row): row is [string, string] => typeof row[1] === "string")) : {}; }

export function MerchantProductForm({ vendorName, inventoryMode, categories, internalCategories = [], product, priceOptions = [] }: { vendorName: string; inventoryMode: InventoryMode; categories: Category[]; internalCategories?: InternalCategory[]; product?: Item & { vendor_product_category_id?: string | null }; priceOptions?: ProductPriceOption[] }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); const element = event.currentTarget; const form = new FormData(element); const db = createClient(); const bucket = db.storage.from("product-media"); const uploaded: string[] = [];
    try {
      const images = Array.isArray(product?.images) ? product.images.filter((item): item is string => typeof item === "string") : [];
      const files = form.getAll("images").filter((item): item is File => item instanceof File && item.size > 0);
      if (images.length + files.length > 5) throw new Error("image-count");
      for (const file of files) {
        if (file.size > 8 * 1024 * 1024) throw new Error("image-file");
        const result = await uploadImageFile(file, "merchant-product");
        uploaded.push(result.path); images.push(result.url);
      }
      form.delete("images");
      const specs = Object.fromEntries(String(form.get("specifications") || "").split("\n").map((line) => line.split(":")).map(([key, ...value]) => [key?.trim(), value.join(":").trim()]).filter(([key, value]) => key && value));
      form.set("images_json", JSON.stringify(images)); form.set("specifications_json", JSON.stringify(specs)); form.set("is_available", form.get("is_available") === "on" ? "true" : "false");
      const result = await saveMerchantProduct(form);
      if (!result.ok) throw new Error(result.reason || "save");
      router.push("/merchant/products"); router.refresh();
    } catch (error) {
      if (uploaded.length) await bucket.remove(uploaded).catch(() => undefined);
      setMessage(error instanceof Error && error.message.startsWith("image") ? "تحقق من الصور: حد أقصى 5 صور، وحجم 8 ميغابايت للصورة." : error instanceof Error && error.message === "category" ? "هذا القسم ليس مرتبطاً بمتجرك." : error instanceof Error && error.message === "price-options" ? "تحقق من أسماء خيارات السعر وأسعارها، وحدد خياراً افتراضياً واحداً على الأقل." : "تعذر حفظ المنتج. تحقق من البيانات وحاول مجدداً.");
    } finally { setBusy(false); }
  }
  const specs = parseSpecs(product?.specifications);
  return <form onSubmit={submit} className="mt-5 grid gap-4 rounded-2xl border border-[var(--line)] p-5 sm:grid-cols-2">
    {product ? <input type="hidden" name="product_id" value={product.id}/> : null}
    <div className="rounded-xl bg-[#eef5df] p-3 text-sm sm:col-span-2"><span className="font-bold">المتجر: </span>{vendorName}</div>
    <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">اسم المنتج<input name="name" required maxLength={160} defaultValue={displayText(product?.name?.ar)} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">وصف المنتج<textarea name="description" rows={4} maxLength={4000} defaultValue={displayText(product?.description?.ar)} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold">السعر بالجنيه<input name="price" type="number" min="0.01" step="0.01" required defaultValue={product?.price || ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold">سعر الخصم<input name="discount_price" type="number" min="0" step="0.01" defaultValue={product?.discount_price || ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <PriceOptionsEditor initialOptions={priceOptions} />
    {tracksInventory(inventoryMode) ? <label className="grid gap-1.5 text-sm font-bold">الكمية المتاحة<input name="stock_quantity" type="number" min="0" step="1" required defaultValue={product?.stock_quantity ?? 0} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label> : <p className="rounded-xl bg-[var(--surface)] p-3 text-xs text-[var(--muted)] sm:col-span-2">لا تُطلب كمية لهذا النمط. التوفر يتحكم به خيار «نشر المنتج وإتاحته للبيع»، وتبقى أي كمية سابقة محفوظة.</p>}
    <label className="grid gap-1.5 text-sm font-bold">رمز المنتج (SKU)<input name="sku" dir="ltr" maxLength={80} defaultValue={product?.sku || ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold">الباركود (اختياري)<input name="barcode" dir="ltr" inputMode="numeric" maxLength={80} pattern="[A-Za-z0-9._-]{3,80}" defaultValue={product?.barcode || ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">القسم الرئيسي<select name="category_id" required defaultValue={product?.category_id || ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"><option value="">اختر القسم</option>{categories.map((category) => <option key={category.id} value={category.id}>{displayText(typeof category.name === "string" ? category.name : category.name?.ar || category.name?.en || "قسم")}</option>)}</select></label>
    <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">تصنيف المتجر الداخلي<select name="vendor_product_category_id" defaultValue={product?.vendor_product_category_id || ""} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"><option value="">بدون تصنيف داخلي</option>{internalCategories.map((category) => <option key={category.id} value={category.id}>{displayText(typeof category.name === "string" ? category.name : category.name.ar || category.name.en || "تصنيف")}</option>)}</select><span className="text-xs font-normal text-[var(--muted)]">يظهر داخل متجرك فقط، ولا يستبدل قسم المنصة.</span></label>
    <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">مواصفات المنتج <span className="text-xs font-normal text-[var(--muted)]">أدخل مواصفة واحدة في كل سطر مثل: اللون: أسود</span><textarea name="specifications" rows={3} defaultValue={Object.entries(specs).map(([key, value]) => `${key}: ${value}`).join("\n")} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">صور المنتج (حد أقصى 5)<input name="images" type="file" accept="image/png,image/jpeg,image/webp" multiple className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-normal"/><span className="text-xs font-normal text-[var(--muted)]">{Array.isArray(product?.images) ? `${product.images.length} صور حالية` : "حد أقصى 8 ميغابايت للصورة."}</span>{Array.isArray(product?.images) && product.images.length ? <span className="flex flex-wrap gap-2">{product.images.filter((image): image is string => typeof image === "string").map((image) => <span key={image} className="relative block"><Image src={image} alt="" width={48} height={48} className="h-12 w-12 rounded-lg object-cover"/><WatermarkOverlay seed={image} compact/></span>)}</span> : null}</label>
    <label className="flex items-center gap-2 text-sm font-bold sm:col-span-2"><input type="checkbox" name="is_available" defaultChecked={product?.is_available ?? true} className="accent-[#f7941d]"/>نشر المنتج وإتاحته للبيع</label>
    <button disabled={busy || categories.length === 0} className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white disabled:opacity-60 sm:col-span-2">{busy ? "جارٍ الحفظ..." : product ? "حفظ التعديلات" : "إضافة المنتج"}</button>
    {!categories.length ? <p className="text-sm text-amber-800 sm:col-span-2">لا توجد أقسام مرتبطة بمتجرك. تواصل مع الإدارة.</p> : null}
    {message ? <p role="alert" className="text-sm text-red-700 sm:col-span-2">{message}</p> : null}
  </form>;
}
