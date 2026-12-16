import { requireMerchant } from "@/lib/auth";
import { localized } from "@/lib/marketplace";
import { MerchantStoreSettingsForm } from "@/components/merchant/store-settings-form";
import { saveMerchantInventoryMode } from "@/app/actions";
import { INVENTORY_MODE_DESCRIPTIONS, INVENTORY_MODE_LABELS, INVENTORY_MODES } from "@/lib/inventory";

export const dynamic = "force-dynamic";

export default async function StoreSettingsPage({ searchParams }: { searchParams: Promise<{ inventory?: string; error?: string }> }) {
  const { db, user, vendor } = await requireMerchant();
  const params = await searchParams;
  const { data: links, error: linksError } = await db.from("vendor_categories").select("category_id").eq("vendor_id", vendor.id);
  const categoryIds = [...new Set([vendor.category_id, ...(links ?? []).map((link) => link.category_id)].filter((id): id is string => Boolean(id)))];
  const { data: categoryRows, error: categoriesError } = categoryIds.length
    ? await db.from("categories").select("id,name").in("id", categoryIds)
    : { data: [], error: null };
  const categories = (categoryRows ?? []).map((category) => localizedCategoryName(category.name));
  const categoryError = linksError || categoriesError;

  return <>
    <h1 className="text-2xl font-black">بيانات المتجر</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">عدّل بيانات المتجر وصوره دون تغيير بيانات دخول المالك.</p>
    {params.inventory === "updated" ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث طريقة إدارة المخزون.</p> : null}
    {params.error === "inventory" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث طريقة إدارة المخزون. لم يتم تأكيد التغيير؛ تحقق من الصلاحيات ثم أعد المحاولة.</p> : null}
    {categoryError ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحميل تصنيفات المتجر؛ يمكنك حفظ بقية البيانات بأمان.</p> : null}
    <MerchantStoreSettingsForm vendor={vendor} ownerEmail={user.email ?? ""} categories={categories}/>
    <section className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5" dir="rtl">
      <h2 className="text-xl font-black">طريقة إدارة مخزون المتجر</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">تؤثر الطريقة على التحقق من الشراء وخصم الكميات. تغييرها لا يمحو الكميات المحفوظة أو الطلبات السابقة.</p>
      {vendor.inventory_mode_available ? <form action={saveMerchantInventoryMode} className="mt-4 grid gap-3">
          <label className="grid gap-2 text-sm font-bold">
            طريقة إدارة المخزون
            <select name="inventory_mode" defaultValue={vendor.inventory_mode} className="rounded-xl border border-[var(--line)] bg-white px-3 py-3">
              {INVENTORY_MODES.map((mode) => <option key={mode} value={mode}>{INVENTORY_MODE_LABELS[mode]}</option>)}
            </select>
          </label>
          {INVENTORY_MODES.map((mode) => <p key={mode} className="text-xs text-[var(--muted)]"><b>{INVENTORY_MODE_LABELS[mode]}:</b> {INVENTORY_MODE_DESCRIPTIONS[mode]}</p>)}
          <p className="text-xs text-[var(--muted)]">عند التحويل إلى المخزون الفعلي، تعود الكميات السابقة للاستخدام. قد تصبح المنتجات ذات الكمية صفر غير قابلة للشراء.</p>
          <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white">حفظ طريقة إدارة المخزون</button>
        </form> : <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">إعدادات نمط المخزون غير متاحة حالياً؛ يلزم تحديث قاعدة البيانات أولاً. يمكنك استخدام بقية إعدادات المتجر.</p>}
    </section>
  </>;
}

function localizedCategoryName(value: unknown): string {
  if (typeof value === "string") return localized(value);
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";

  const translations: Record<string, string> = {};
  for (const [locale, text] of Object.entries(value)) {
    if (typeof text === "string") translations[locale] = text;
  }
  return localized(translations);
}
