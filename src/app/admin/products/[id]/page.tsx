import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { AdminProductForm } from "@/components/admin/product-form";
import type { Category } from "@/lib/marketplace";
import { DeleteAdminProductButton } from "@/components/admin/delete-product-button";
import { duplicateAdminProduct } from "@/app/actions";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";
export const dynamic = "force-dynamic";
export default async function EditAdminProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const requestId = crypto.randomUUID();
  const pageStartedAt = monotonicNow();
  const { id } = await params; const { error: actionError } = await searchParams;
  const authorizationStartedAt = monotonicNow();
  const { db } = await requireAdminPermission("catalog.manage");
  const authorizationMs = Number((monotonicNow() - authorizationStartedAt).toFixed(1));
  const dataStartedAt = monotonicNow();
  const queryDurations: Record<string, number> = {};
  const timedQuery = async <T,>(name: string, query: () => Promise<T> | PromiseLike<T>) => {
    const startedAt = monotonicNow();
    try {
      return await query();
    } finally {
      queryDurations[name] = Number((monotonicNow() - startedAt).toFixed(1));
    }
  };
  const queryFanoutStartedAt = monotonicNow();
  const productQuery = timedQuery("product", () => db.from("products").select("id,name,description,vendor_id,category_id,vendor_product_category_id,price,discount_price,sku,barcode,images,specifications,is_available,is_featured").eq("id", id).maybeSingle());
  const inventoryQuery = productQuery.then(({ data: loadedProduct }) => loadedProduct
    ? timedQuery("authorizedInventory", () => db.rpc("get_authorized_product_inventory", {
      p_vendor_id: loadedProduct.vendor_id,
      p_product_ids: [id],
      p_stock_filter: null,
    }))
    : null);
  const [{ data: product }, { data: categories }, { data: rows }, { data: variants, error: variantsError }, inventoryResult] = await Promise.all([
    productQuery,
    timedQuery("categories", () => db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order")),
    timedQuery("approvedStoreCategoryOptions", () => db.from("vendor_categories").select("vendor_id,category_id,vendor:vendors!inner(business_name,status,inventory_mode)").eq("vendor.status", "approved")),
    timedQuery("priceOptions", () => db.from("product_variants").select("id,name,price_delta,is_available,is_default,sort_order").eq("product_id", id).order("sort_order")),
    inventoryQuery,
  ]);
  const queryFanoutMs = Number((monotonicNow() - queryFanoutStartedAt).toFixed(1));
  if (variantsError) throw variantsError;
  if (!product) notFound();
  if (!inventoryResult) throw new Error("Inventory lookup was skipped for a loaded product.");
  if (inventoryResult.error) throw inventoryResult.error;
  const inventory = inventoryResult.data;
  logServerPerformance("matjark_admin_product_edit", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    return {
      requestId,
      pathname: "/admin/products/[id]/edit",
      actionName: "EditAdminProductPage",
      stageName: "data-ready",
      authorizationMs,
      ...summarizeSupabaseFetches(snapshot),
      supabaseRequests: snapshot.requests,
      queryDurations,
      queryFanoutMs,
      editOptionStoreRows: rows?.length ?? 0,
      priceOptionRows: variants?.length ?? 0,
      imageCount: Array.isArray(product.images) ? product.images.length : 0,
      inventoryRows: inventory?.length ?? 0,
      dataFetchMs: Number((monotonicNow() - dataStartedAt).toFixed(1)),
      componentPreparationMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
      renderTiming: "Next.js outer request logs measure response completion; this event occurs before React rendering finishes",
    };
  });
  const productWithStock = { ...product, stock_quantity: inventory?.[0]?.stock_quantity ?? 0 };
  const priceOptions = (variants ?? []).map((variant, index) => ({
    id: variant.id,
    name: typeof variant.name === "string" ? variant.name : String(variant.name?.ar || variant.name?.en || ""),
    price: String(Number(product.price) + Number(variant.price_delta)),
    is_available: variant.is_available,
    is_default: variant.is_default,
    sort_order: variant.sort_order ?? index,
  }));
  const stores = (rows ?? []).flatMap((row) => { const vendor = Array.isArray(row.vendor) ? row.vendor[0] : row.vendor; return vendor ? [{ vendor_id: row.vendor_id, vendor_name: vendor.business_name, category_id: row.category_id, inventory_mode: vendor.inventory_mode }] : []; });
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-black">تعديل المنتج</h1><form action={duplicateAdminProduct}><input type="hidden" name="product_id" value={product.id}/><button className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold">نسخ المنتج كمسودة</button></form></div>{actionError ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تنفيذ العملية على المنتج.</p> : null}<p className="mt-2 text-xs text-[var(--muted)]">تُنشأ النسخة بمخزون صفر وتكون مخفية حتى تراجعها.</p><AdminProductForm categories={(categories ?? []) as Category[]} stores={stores} product={productWithStock} priceOptions={priceOptions}/><div className="mt-3"><DeleteAdminProductButton productId={product.id}/></div></>;
}
