import { notFound } from "next/navigation";
import { requireMerchant } from "@/lib/auth";
import { MerchantProductForm } from "@/components/merchant/product-form";
import { setMerchantProductAvailability } from "@/app/actions";
import { DeleteMerchantProductButton } from "@/components/merchant/delete-product-button";
import { MerchantProductAvailabilityButton } from "@/components/merchant/product-availability-button";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";

export const dynamic = "force-dynamic";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const requestId = crypto.randomUUID();
  const pageStartedAt = monotonicNow();
  const { id } = await params;
  const merchantContextStartedAt = monotonicNow();
  const { db, vendor } = await requireMerchant();
  const merchantContextMs = Number((monotonicNow() - merchantContextStartedAt).toFixed(1));

  const queryDurations: Record<string, number> = {};
  const timedQuery = async <T,>(name: string, query: () => Promise<T> | PromiseLike<T>) => {
    const startedAt = monotonicNow();
    try {
      return await query();
    } finally {
      queryDurations[name] = Number((monotonicNow() - startedAt).toFixed(1));
    }
  };

  const dataFanoutStartedAt = monotonicNow();
  const productQuery = timedQuery("product", () => db.from("products").select("id,name,description,price,discount_price,category_id,vendor_product_category_id,images,is_available,sku,barcode,specifications").eq("id", id).eq("vendor_id", vendor.id).maybeSingle());
  const inventoryQuery = productQuery.then(({ data: loadedProduct }) => loadedProduct
    ? timedQuery("authorizedInventoryRpc", () => db.rpc("get_authorized_product_inventory", {
      p_vendor_id: vendor.id,
      p_product_ids: [id],
      p_stock_filter: null,
    }))
    : null);
  const [productResult, assignmentsResult, internalCategoriesResult, variantsResult, inventoryResult] = await Promise.all([
    productQuery,
    timedQuery("assignedPlatformCategories", () => db.from("vendor_categories").select("category_id,category:categories!inner(id,name,slug,image_url,sort_order)").eq("vendor_id", vendor.id).eq("category.is_active", true)),
    timedQuery("internalCategories", () => db.from("vendor_product_categories").select("id,name").eq("vendor_id", vendor.id).eq("is_active", true).order("sort_order")),
    timedQuery("priceOptions", () => db.from("product_variants").select("id,name,price_delta,is_available,is_default,sort_order").eq("product_id", id).order("sort_order")),
    inventoryQuery,
  ]);
  const dataFanoutWallMs = Number((monotonicNow() - dataFanoutStartedAt).toFixed(1));
  if (variantsResult.error) throw variantsResult.error;
  const product = productResult.data;
  if (!product) {
    logServerPerformance("matjark_merchant_product_edit", () => ({
      requestId,
      pathname: "/merchant/products/[id]/edit",
      actionName: "EditProductPage",
      stageName: "initial-data-reads",
      outcome: "not-found",
      merchantContextMs,
      queryDurations,
      dataFanoutWallMs,
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      serverComponentPreReturnMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    }));
    notFound();
  }

  if (!inventoryResult) throw new Error("Inventory lookup was skipped for a loaded product.");
  if (inventoryResult.error) throw inventoryResult.error;

  const productWithStock = { ...product, stock_quantity: inventoryResult.data?.[0]?.stock_quantity ?? 0 };
  const priceOptions = (variantsResult.data ?? []).map((variant, index) => ({
    id: variant.id,
    name: typeof variant.name === "string" ? variant.name : String(variant.name?.ar || variant.name?.en || ""),
    price: String(Number(product.price) + Number(variant.price_delta)),
    is_available: variant.is_available,
    is_default: variant.is_default,
    sort_order: variant.sort_order ?? index,
  }));
  const categories = (assignmentsResult.data ?? []).flatMap((assignment) => {
    const category = Array.isArray(assignment.category) ? assignment.category[0] : assignment.category;
    return category ? [category] : [];
  }).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  const componentPreparationMs = Number((monotonicNow() - pageStartedAt - merchantContextMs - dataFanoutWallMs).toFixed(1));

  logServerPerformance("matjark_merchant_product_edit", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    return {
      requestId,
      pathname: "/merchant/products/[id]/edit",
      actionName: "EditProductPage",
      stageName: "server-component-data",
      outcome: "loaded",
      errorCategory: snapshot.requests.some((request) => request.errorCategory) ? "supabase_request" : null,
      merchantContextMs,
      queryDurations,
      dataFanoutWallMs,
      productFound: true,
      rowCounts: {
        assignedCategories: categories.length,
        internalCategories: internalCategoriesResult.data?.length ?? 0,
        priceOptions: variantsResult.data?.length ?? 0,
        images: Array.isArray(product.images) ? product.images.length : 0,
      },
      componentPreparationMs,
      renderTiming: "Server Component pre-return only; complete rendering is measured by the outer Next.js request",
      ...summarizeSupabaseFetches(snapshot),
      supabaseRequests: snapshot.requests,
      serverComponentPreReturnMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    };
  });

  return <>
    <h1 className="text-2xl font-black">تعديل المنتج</h1>
    <MerchantProductForm vendorName={vendor.business_name} inventoryMode={vendor.inventory_mode} categories={categories} internalCategories={internalCategoriesResult.data ?? []} product={productWithStock} priceOptions={priceOptions}/>
    <div className="mt-3 flex flex-wrap gap-2">
      <form action={setMerchantProductAvailability}>
        <input type="hidden" name="product_id" value={product.id}/>
        <MerchantProductAvailabilityButton isAvailable={product.is_available}/>
      </form>
      <DeleteMerchantProductButton productId={product.id} productName={typeof product.name === "string" ? product.name : String(product.name?.ar || product.name?.en || "المنتج")}/>
    </div>
  </>;
}
