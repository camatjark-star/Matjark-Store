import { requireSuperAdmin } from "@/lib/auth";
import { NewStoreForm } from "@/components/admin/new-store-form";
import type { Category } from "@/lib/marketplace";

export const dynamic = "force-dynamic";

export default async function NewAdminStorePage() {
  const { db } = await requireSuperAdmin("/admin/stores/new");
  const [{ data: categories }, { data: owners }] = await Promise.all([
    db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order"),
    db.from("profiles").select("id,full_name,email").in("role", ["customer", "vendor"]).eq("is_active", true).order("full_name").limit(500),
  ]);
  return <><h1 className="text-2xl font-black">إضافة متجر</h1><p className="mt-2 text-sm text-[var(--muted)]">اختر حساباً موجوداً موثقاً في النظام. ينشأ المتجر قيد المراجعة ولا يصبح ظاهراً قبل الاعتماد.</p><div className="mt-5"><NewStoreForm categories={(categories ?? []) as Category[]} owners={owners ?? []}/></div></>;
}
