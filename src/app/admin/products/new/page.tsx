import { requireAdminPermission } from "@/lib/auth";
import { AdminProductForm } from "@/components/admin/product-form";
import type { Category } from "@/lib/marketplace";
export const dynamic = "force-dynamic";
export default async function NewAdminProductPage() {
  const { db } = await requireAdminPermission("catalog.manage");
  const [{ data: categories }, { data: rows }] = await Promise.all([
    db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order"),
    db.from("vendor_categories").select("vendor_id,category_id,vendor:vendors!inner(business_name,status,inventory_mode)").eq("vendor.status", "approved"),
  ]);
  const stores = (rows ?? []).flatMap((row) => { const vendor = Array.isArray(row.vendor) ? row.vendor[0] : row.vendor; return vendor ? [{ vendor_id: row.vendor_id, vendor_name: vendor.business_name, category_id: row.category_id, inventory_mode: vendor.inventory_mode }] : []; });
  return <><h1 className="text-2xl font-black">إضافة منتج إدارياً</h1><AdminProductForm categories={(categories ?? []) as Category[]} stores={stores}/></>;
}
