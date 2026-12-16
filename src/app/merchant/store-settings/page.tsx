import { requireMerchant } from "@/lib/auth";
import { displayText } from "@/lib/localization";
import { MerchantStoreSettingsForm } from "@/components/merchant/store-settings-form";

export const dynamic = "force-dynamic";

export default async function StoreSettingsPage() {
  const { db, user, vendor } = await requireMerchant();
  const { data: links, error: linksError } = await db.from("vendor_categories").select("category_id").eq("vendor_id", vendor.id);
  const categoryIds = [...new Set([vendor.category_id, ...(links ?? []).map((link) => link.category_id)].filter((id): id is string => Boolean(id)))];
  const { data: categoryRows, error: categoriesError } = categoryIds.length
    ? await db.from("categories").select("id,name").in("id", categoryIds)
    : { data: [], error: null };
  const categories = (categoryRows ?? []).map((category) => displayText(category.name));
  const categoryError = linksError || categoriesError;

  return <>
    <h1 className="text-2xl font-black">بيانات المتجر</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">عدّل بيانات المتجر وصوره دون تغيير بيانات دخول المالك.</p>
    {categoryError ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحميل تصنيفات المتجر؛ يمكنك حفظ بقية البيانات بأمان.</p> : null}
    <MerchantStoreSettingsForm vendor={vendor} ownerEmail={user.email ?? ""} categories={categories}/>
  </>;
}
