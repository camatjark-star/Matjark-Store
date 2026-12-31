import { ProductCard } from "@/components/storefront/product-card";
import { t } from "@/i18n";
import type { Product } from "@/lib/marketplace";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

const SECTION_LIMIT = 4;
const QUERY_LIMIT = 8;

type Props = {
  productId: string;
  vendorId: string;
  localStoreId?: string | null;
  categoryId: string | null;
};

async function readProducts(query: PromiseLike<{ data: unknown; error: unknown }>) {
  const { data, error } = await query;
  if (error) throw error;
  return Array.isArray(data) ? data as Product[] : [];
}

function ProductCards({ title, products }: { title: string; products: Product[] }) {
  if (products.length === 0) return null;
  return <section className="mt-10" aria-label={title}>
    <h2 className="mb-4 text-xl font-black sm:text-2xl">{title}</h2>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
      {products.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  </section>;
}

export function ProductRelatedItemsLoading() {
  return <div className="mx-auto mt-10 max-w-6xl px-4" role="status" aria-label={t("productSuggestions.loading")} aria-busy="true">
    <div className="mb-4 h-7 w-48 animate-pulse rounded-lg bg-[var(--surface)]" />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
      {Array.from({ length: SECTION_LIMIT }, (_, index) => <div key={index} className="overflow-hidden rounded-2xl border border-[var(--line)]">
        <div className="aspect-square animate-pulse bg-[var(--surface)]" />
        <div className="space-y-2 p-3"><div className="h-4 w-4/5 animate-pulse rounded bg-[var(--surface)]" /><div className="h-4 w-2/5 animate-pulse rounded bg-[var(--surface)]" /></div>
      </div>)}
    </div>
  </div>;
}

async function loadRelatedProducts({ productId, vendorId, localStoreId, categoryId }: Props) {
  try {
    const db = await createClient();
    const publicProducts = () => db.from("products")
      .select(PRODUCT_CARD_SELECT)
      .eq("is_available", true)
      .neq("id", productId)
      .order("created_at", { ascending: false })
      .limit(QUERY_LIMIT);

    const storeQuery = vendorId
      ? readProducts(publicProducts().eq("vendor_id", vendorId))
      : localStoreId
        ? readProducts(publicProducts().eq("local_store_id", localStoreId))
        : Promise.resolve([] as Product[]);
    const categoryQuery = categoryId
      ? readProducts(publicProducts().eq("category_id", categoryId))
      : Promise.resolve([] as Product[]);
    const [storeResult, categoryResult] = await Promise.allSettled([storeQuery, categoryQuery]);

    const related = storeResult.status === "fulfilled"
      ? storeResult.value.filter((product) => product.id !== productId).slice(0, SECTION_LIMIT)
      : [];
    const shownIds = new Set([productId, ...related.map((product) => product.id)]);
    const suggested = categoryResult.status === "fulfilled"
      ? categoryResult.value.filter((product) => !shownIds.has(product.id)).slice(0, SECTION_LIMIT)
      : [];
    const failed = storeResult.status === "rejected" || categoryResult.status === "rejected";

    if (storeResult.status === "rejected") console.error("Could not load same-store product suggestions.");
    if (categoryResult.status === "rejected") console.error("Could not load same-category product suggestions.");
    return { related, suggested, failed };
  } catch {
    console.error("Could not initialize product suggestions.");
    return { related: [] as Product[], suggested: [] as Product[], failed: true };
  }
}

export async function ProductRelatedItems(props: Props) {
  const { related, suggested, failed } = await loadRelatedProducts(props);
  if (related.length === 0 && suggested.length === 0) {
    return failed
      ? <p className="mx-auto mt-8 max-w-6xl px-4 pb-8 text-sm text-[var(--muted)]" role="status">{t("productSuggestions.loadFailed")}</p>
      : null;
  }

  return <div className="mx-auto max-w-6xl px-4 pb-10">
    {failed ? <p className="mb-4 text-sm text-[var(--muted)]" role="status">{t("productSuggestions.partialLoadFailed")}</p> : null}
    <ProductCards title={t("productSuggestions.sameStore")} products={related} />
    <ProductCards title={t("productSuggestions.sameCategory")} products={suggested} />
  </div>;
}
