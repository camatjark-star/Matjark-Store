import type { Metadata } from "next";
import { requireMerchant } from "@/lib/auth";
import { ProductImportWizard } from "@/components/merchant/product-import-wizard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "استيراد المنتجات", robots: { index: false, follow: false } };

export default async function MerchantProductImportPage() {
  const { db, vendor } = await requireMerchant("/merchant/products/import");
  const [{ data: assignments }, { data: history }] = await Promise.all([
    db.from("vendor_categories").select("category_id").eq("vendor_id", vendor.id),
    db.from("product_import_jobs").select("id,source_name,imported_count,skipped_count,updated_count,created_at").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(10),
  ]);
  const categoryIds = (assignments ?? []).map((assignment) => assignment.category_id);
  const { data: categories } = categoryIds.length
    ? await db.from("categories").select("id,name").in("id", categoryIds).eq("is_active", true).order("name")
    : { data: [] };

  return <ProductImportWizard stores={[{ id: vendor.id, name: vendor.business_name }]} categories={categories ?? []} history={history ?? []} />;
}
