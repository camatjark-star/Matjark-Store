import { requireMerchant } from "@/lib/auth";
import { MerchantProductForm } from "@/components/merchant/product-form";
export const dynamic = "force-dynamic";
export default async function NewProductPage() {
  const { db, vendor } = await requireMerchant();
  const [{ data: assignments }, { data: internalCategories }] = await Promise.all([
    db.from("vendor_categories").select("category_id").eq("vendor_id", vendor.id),
    db.from("vendor_product_categories").select("id,name").eq("vendor_id", vendor.id).eq("is_active", true).order("sort_order"),
  ]);
  const ids = (assignments ?? []).map((row) => row.category_id);
  const { data: categories } = ids.length ? await db.from("categories").select("id,name,slug,image_url").in("id", ids).eq("is_active", true).order("sort_order") : { data: [] };
  return <><h1 className="text-2xl font-black">إضافة منتج</h1><MerchantProductForm vendorName={vendor.business_name} inventoryMode={vendor.inventory_mode} categories={categories ?? []} internalCategories={internalCategories ?? []}/></>;
}
