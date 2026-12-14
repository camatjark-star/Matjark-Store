import { requireMerchant } from "@/lib/auth";
import { saveMerchantInternalCategory, setMerchantInternalCategoryStatus } from "@/app/actions";
import { DeleteInternalCategoryButton } from "@/components/merchant/delete-internal-category-button";
import { t } from "@/i18n";

export const dynamic = "force-dynamic";

export default async function MerchantCategoriesPage({ searchParams }: { searchParams: Promise<{ archived?: string; deleted?: string; error?: string }> }) {
  const { db, vendor } = await requireMerchant();
  const [{ data, error }, { data: usage }, params] = await Promise.all([
    db.from("vendor_product_categories").select("id,name,sort_order,is_active,created_at").eq("vendor_id", vendor.id).order("sort_order").order("created_at"),
    db.rpc("get_merchant_internal_category_usage", { p_vendor_id: vendor.id }),
    searchParams,
  ]);
  const productCounts = new Map<string, number>(((usage ?? []) as { category_id: string; product_count: number }[]).map((row) => [row.category_id, Number(row.product_count)]));
  return <>
    <h1 className="text-2xl font-black">تصنيفات المتجر</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">هذه التصنيفات خاصة بمتجرك، ومنفصلة عن أقسام المنصة.</p>
    {params.archived ? <p role="status" className="mt-3 rounded-xl bg-[var(--accent-soft)] p-3 text-sm">{t("merchantCategory.archived")}</p> : null}
    {params.deleted ? <p role="status" className="mt-3 rounded-xl bg-[var(--accent-soft)] p-3 text-sm">{t("merchantCategory.deleted")}</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">{t("merchantCategory.deleteFailed")}</p> : null}
    <form action={saveMerchantInternalCategory} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-[1fr_9rem_auto]">
      <label className="grid gap-1 text-sm font-bold">اسم التصنيف<input name="name" required maxLength={100} placeholder="مثال: مشروبات" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">الترتيب<input name="sort_order" type="number" min="0" max="10000" defaultValue="0" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <button className="self-end rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إضافة تصنيف</button>
    </form>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل التصنيفات. تحقق من تحديث قاعدة البيانات.</p> : data?.length ? <div className="mt-5 grid gap-2">{data.map((category) => {
      const productCount = productCounts.get(category.id) ?? 0;
      return <article key={category.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3">
        <div><p className="font-bold">{typeof category.name === "string" ? category.name : category.name.ar || category.name.en || "تصنيف"}</p><p className="text-xs text-[var(--muted)]">الترتيب {category.sort_order} · {category.is_active ? "نشط" : "موقف"} · {productCount.toLocaleString("ar-EG")} منتج</p></div>
        <form action={setMerchantInternalCategoryStatus}><input type="hidden" name="category_id" value={category.id}/><button name="is_active" value={category.is_active ? "false" : "true"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{category.is_active ? "إيقاف" : "إعادة التفعيل"}</button></form>
        <DeleteInternalCategoryButton categoryId={category.id} productCount={productCount}/>
        <form action={saveMerchantInternalCategory} className="grid w-full gap-2 border-t border-[var(--line)] pt-3 sm:grid-cols-[1fr_8rem_auto]"><input type="hidden" name="category_id" value={category.id}/><input name="name" required maxLength={100} defaultValue={typeof category.name === "string" ? category.name : category.name.ar || category.name.en || ""} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm"/><input name="sort_order" type="number" min="0" max="10000" defaultValue={category.sort_order} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm"/><button className="rounded-lg bg-[var(--ink)] px-3 py-2 text-xs font-bold text-[var(--canvas)]">حفظ التعديل</button></form>
      </article>;
    })}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لم تنشئ تصنيفات داخلية بعد.</p>}
  </>;
}
