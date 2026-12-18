import { notFound } from "next/navigation";
import { requireMerchant } from "@/lib/auth";
import { MerchantProductForm } from "@/components/merchant/product-form";
import { setMerchantProductAvailability } from "@/app/actions";
import { DeleteMerchantProductButton } from "@/components/merchant/delete-product-button";
export const dynamic = "force-dynamic";
export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { db, vendor } = await requireMerchant();
  const [{ data: product }, { data: assignments }, { data: internalCategories }, { data: variants, error: variantsError }] = await Promise.all([
    db.from("products").select("id,name,description,price,discount_price,category_id,vendor_product_category_id,images,is_available,sku,barcode,specifications").eq("id", id).eq("vendor_id", vendor.id).maybeSingle(),
    db.from("vendor_categories").select("category_id").eq("vendor_id", vendor.id),
    db.from("vendor_product_categories").select("id,name").eq("vendor_id", vendor.id).eq("is_active", true).order("sort_order"),
    db.from("product_variants").select("id,name,price_delta,is_available,is_default,sort_order").eq("product_id", id).order("sort_order"),
  ]);
  if (variantsError) throw variantsError;
  if (!product) notFound();
  const { data: inventory, error: inventoryError } = await db.rpc("get_authorized_product_inventory", {
    p_vendor_id: vendor.id,
    p_product_ids: [id],
    p_stock_filter: null,
  });
  if (inventoryError) throw inventoryError;
  const productWithStock = { ...product, stock_quantity: inventory?.[0]?.stock_quantity ?? 0 };
  const priceOptions = (variants ?? []).map((variant, index) => ({
    id: variant.id,
    name: typeof variant.name === "string" ? variant.name : String(variant.name?.ar || variant.name?.en || ""),
    price: String(Number(product.price) + Number(variant.price_delta)),
    is_available: variant.is_available,
    is_default: variant.is_default,
    sort_order: variant.sort_order ?? index,
  }));
  const ids = (assignments ?? []).map((row) => row.category_id);
  const { data: categories } = ids.length ? await db.from("categories").select("id,name,slug,image_url").in("id", ids).eq("is_active", true).order("sort_order") : { data: [] };
  return <><h1 className="text-2xl font-black">تعديل المنتج</h1><MerchantProductForm vendorName={vendor.business_name} inventoryMode={vendor.inventory_mode} categories={categories ?? []} internalCategories={internalCategories ?? []} product={productWithStock} priceOptions={priceOptions}/><div className="mt-3 flex flex-wrap gap-2"><form action={setMerchantProductAvailability}><input type="hidden" name="product_id" value={product.id}/><button name="is_available" value={product.is_available ? "false" : "true"} className="rounded-xl border border-[var(--line)] px-4 py-3 text-sm font-bold">{product.is_available ? "إيقاف عرض المنتج" : "إعادة نشر المنتج"}</button></form><DeleteMerchantProductButton productId={product.id}/></div></>;
}
