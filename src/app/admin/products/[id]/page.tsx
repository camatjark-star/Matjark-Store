import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { AdminProductForm } from "@/components/admin/product-form";
import type { Category } from "@/lib/marketplace";
import { DeleteAdminProductButton } from "@/components/admin/delete-product-button";
import { duplicateAdminProduct } from "@/app/actions";
export const dynamic = "force-dynamic";
export default async function EditAdminProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params; const { error: actionError } = await searchParams; const { db } = await requireAdminPermission("catalog.manage");
  const [{ data: product }, { data: categories }, { data: rows }] = await Promise.all([
    db.from("products").select("id,name,description,vendor_id,category_id,price,discount_price,stock_quantity,sku,barcode,images,specifications,is_available,is_featured").eq("id", id).maybeSingle(),
    db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order"),
    db.from("vendor_categories").select("vendor_id,category_id,vendor:vendors!inner(business_name,status)").eq("vendor.status", "approved"),
  ]);
  if (!product) notFound();
  const stores = (rows ?? []).flatMap((row) => { const vendor = Array.isArray(row.vendor) ? row.vendor[0] : row.vendor; return vendor ? [{ vendor_id: row.vendor_id, vendor_name: vendor.business_name, category_id: row.category_id }] : []; });
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-black">تعديل المنتج</h1><form action={duplicateAdminProduct}><input type="hidden" name="product_id" value={product.id}/><button className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">نسخ المنتج كمسودة</button></form></div>{actionError ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تنفيذ العملية على المنتج.</p> : null}<p className="mt-2 text-xs text-[var(--muted)]">تُنشأ النسخة بمخزون صفر وتكون مخفية حتى تراجعها.</p><AdminProductForm categories={(categories ?? []) as Category[]} stores={stores} product={product}/><div className="mt-3"><DeleteAdminProductButton productId={product.id}/></div></>;
}
