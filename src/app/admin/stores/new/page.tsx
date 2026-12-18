import { requireAdminPermission } from "@/lib/auth";
import { NewStoreForm } from "@/components/admin/new-store-form";
import type { StoreOwner } from "@/components/admin/store-owner-picker";
import type { Category } from "@/lib/marketplace";

export const dynamic = "force-dynamic";

export default async function NewAdminStorePage() {
  const { db } = await requireAdminPermission("stores.manage", "/admin/stores/new");
  const [{ data: categories, error: categoryError }, { data: owners, error: ownerError }] = await Promise.all([
    db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order"),
    db.rpc("search_admin_store_owners", { p_query: "" }),
  ]);
  return <>
    <h1 className="text-2xl font-black">إضافة متجر</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">اختر حساب تاجر موجوداً أو أنشئ حساباً جديداً بالبريد الإلكتروني. ينشأ المتجر قيد المراجعة ولا يظهر للعملاء قبل اعتماده.</p>
    {categoryError || ownerError ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل التصنيفات أو حسابات المالكين. أعد المحاولة أو تحقق من صلاحيات إدارة المتاجر.</p> : null}
    <div className="mt-5">
      <NewStoreForm categories={(categories ?? []) as Category[]} owners={(owners ?? []) as StoreOwner[]}/>
    </div>
  </>;
}
