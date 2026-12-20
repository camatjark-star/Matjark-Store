import Link from "next/link";
import Image from "next/image";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import { requireMerchant } from "@/lib/auth";
import { formatPrice, localized, productImage } from "@/lib/marketplace";
import { ProductExportControls } from "@/components/merchant/product-export-controls";
import { DeleteMerchantProductButton } from "@/components/merchant/delete-product-button";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";

export const dynamic = "force-dynamic";

export default async function MerchantProductsPage({ searchParams }: { searchParams: Promise<{ deleted?: string; archived?: string; error?: string }> }) {
  const requestId = crypto.randomUUID();
  const pageStartedAt = monotonicNow();
  const params = await searchParams;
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
  const queryFanoutStartedAt = monotonicNow();
  const [{ data, error }, { data: cats, error: catsError }, { data: assignments, error: assignmentsError }] = await Promise.all([
    timedQuery("products", () => db.from("products").select("id,name,images,price,is_available,created_at,variants:product_variants(id,is_available)").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(100)),
    timedQuery("internalProductCategories", () => db.from("vendor_product_categories").select("id,name").eq("vendor_id", vendor.id).eq("is_active", true).order("sort_order")),
    timedQuery("approvedPlatformCategories", () => db.from("vendor_categories").select("category_id,category:categories!inner(id,name,sort_order)").eq("vendor_id", vendor.id).eq("category.is_active", true)),
  ]);
  const queryFanoutMs = Number((monotonicNow() - queryFanoutStartedAt).toFixed(1));
  const platformCats = (assignments ?? []).flatMap((assignment) => {
    const category = Array.isArray(assignment.category) ? assignment.category[0] : assignment.category;
    return category ? [{ ...category, scope: "platform" as const }] : [];
  }).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  const categories = [
    ...(cats ?? []).map((category) => ({ ...category, scope: "store" as const })),
    ...platformCats,
  ];
  logServerPerformance("matjark_merchant_products", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    return {
      requestId,
      pathname: "/merchant/products",
      actionName: "MerchantProductsPage",
      stageName: "server-component-data",
      outcome: error ? "loaded-with-products-error" : "loaded",
      errorCategory: error?.code || catsError?.code || assignmentsError?.code ? "database_query" : null,
      merchantContextMs,
      queryDurations,
      queryFanoutMs,
      rowCounts: { products: data?.length ?? 0, internalCategories: cats?.length ?? 0, platformCategories: platformCats.length },
      renderTiming: "Server Component pre-return only; complete rendering is measured by the outer Next.js request",
      ...summarizeSupabaseFetches(snapshot),
      supabaseRequests: snapshot.requests,
      serverComponentPreReturnMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    };
  });

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-black">المنتجات</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">إدارة منتجات {vendor.business_name} وتنزيل تقاريرها.</p>
      </div>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
        <Link href="/merchant/products/import" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] px-3 text-center text-sm font-bold">استيراد المنتجات</Link>
        <Link href="/merchant/products/new" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--brand-orange)] px-3 text-center text-sm font-bold text-white">إضافة منتج</Link>
      </div>
    </div>

    <ProductExportControls products={(data ?? []).map((product) => ({ id: product.id, name: product.name }))} categories={categories} />
    {params.deleted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم حذف المنتج.</p> : null}
    {params.archived ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">المنتج مرتبط بطلبات سابقة، لذا أُخفي بدلاً من حذفه.</p> : null}
    {params.error === "delete" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حذف المنتج.</p> : null}
    {error ? <p role="status" className="mt-5 text-sm text-[var(--muted)]">تعذر تحميل المنتجات.</p> : data?.length ? (
      <div className="mt-5 grid gap-2">
        {data.map((product) => {
          const image = productImage(product.images);
          const activeOptions = product.variants?.filter((option) => option.is_available).length ?? 0;
          const name = localized(product.name);
          return <article key={product.id} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-3 gap-y-2 rounded-2xl border border-[var(--line)] p-3 sm:flex sm:gap-3">
            <Link href={`/merchant/products/${product.id}/edit`} className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)] sm:flex-1">
              {image ? <span className="relative block shrink-0"><Image src={image} alt="" width={64} height={64} className="h-16 w-16 rounded-xl object-cover"/><WatermarkOverlay seed={`product-${product.id}-0`} compact/></span> : <span aria-hidden="true" className="h-16 w-16 shrink-0 rounded-xl bg-[var(--surface)]"/>}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-bold">{name}</span>
                <span className="mt-1 block text-xs text-[var(--muted)]">{formatPrice(Number(product.price))}{activeOptions > 1 ? ` · ${activeOptions} خيارات أسعار` : ""}</span>
              </span>
            </Link>
            <DeleteMerchantProductButton productId={product.id} productName={name}/>
            <div className="col-span-2 flex min-h-10 items-center justify-between gap-2 border-t border-[var(--line)] pt-2 sm:col-span-1 sm:ml-auto sm:min-h-0 sm:border-0 sm:pt-0">
              <span className={`text-xs font-bold ${product.is_available ? "text-[#688d2e]" : "text-[var(--muted)]"}`}>{product.is_available ? "منشور" : "مخفي"}</span>
              <Link href={`/merchant/products/${product.id}/edit`} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--line)] px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]">تعديل</Link>
            </div>
          </article>;
        })}
      </div>
    ) : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لم تضف منتجات بعد.</p>}
  </>;
}
