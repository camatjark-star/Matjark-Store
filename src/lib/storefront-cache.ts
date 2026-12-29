import "server-only";
import { createHash } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import type { Banner, Category, Product } from "@/lib/marketplace";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { PUBLIC_SUPABASE_READ_TIMEOUT_MS, runPublicSupabaseRead } from "@/lib/supabase/public-read-limits";
import { createSupabaseFetchTracker, isPerformanceDiagnosticsEnabled, logLocalServerPerformance } from "@/lib/performance-diagnostics";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";

type PublicShelfKind = "featured" | "latest" | "discounts";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
// Do not pass Supabase configuration as unstable_cache arguments: Next includes
// arguments in cache diagnostics. A fingerprint separates environments without
// writing the endpoint or publishable key into dev logs.
const supabaseConfigFingerprint = createHash("sha256")
  .update(`${supabaseUrl}\n${supabaseKey}`)
  .digest("hex");
const readCategories = unstable_cache(
  async (): Promise<Category[]> => {
    const queryStartedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    try {
      const { data, error } = await db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order").abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
      if (error) throw error;
      const categories = (data ?? []) as Category[];
      logLocalServerPerformance("matjark_store_categories_query", {
        outcome: "loaded",
        queryMs: Number((performance.now() - queryStartedAt).toFixed(1)),
        logicalSupabaseCalls: 1,
        categoryCount: categories.length,
        supabaseRequests: tracker?.snapshot().requests ?? null,
      });
      return categories;
    } catch (error) {
      logLocalServerPerformance("matjark_store_categories_query", {
        outcome: "failed",
        queryMs: Number((performance.now() - queryStartedAt).toFixed(1)),
        logicalSupabaseCalls: 1,
        errorCode: error && typeof error === "object" && "code" in error ? String(error.code) : null,
        errorName: error instanceof Error ? error.name : "unknown",
        supabaseRequests: tracker?.snapshot().requests ?? null,
      });
      throw error;
    }
  },
  ["storefront-categories-v2", supabaseConfigFingerprint],
  { revalidate: 300, tags: ["storefront-categories"] },
);

export async function getCachedStorefrontCategories() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { categories: [] as Category[], configured: false, failed: false };
  const result = await runPublicSupabaseRead("storefront:categories", readCategories);
  if (!result.ok) {
    if (result.shouldLog) console.warn("Storefront categories request failed.", getSafeErrorDetails(result.error));
    return { categories: [] as Category[], configured: true, failed: true };
  }
  return { categories: result.value, configured: true, failed: false };
}

const readBestSellingProductIds = unstable_cache(
  async (limit: number): Promise<string[]> => {
    const queryStartedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    try {
      const { data, error } = await db.rpc("get_best_selling_products", { p_limit: limit }).abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
      if (error) throw error;
      const ids = ((data ?? []) as { product_id: string }[])
        .map((row) => row.product_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      logLocalServerPerformance("matjark_store_popular_ids_query", {
        outcome: "loaded",
        queryMs: Number((performance.now() - queryStartedAt).toFixed(1)),
        logicalSupabaseCalls: 1,
        idCount: ids.length,
        supabaseRequests: tracker?.snapshot().requests ?? null,
      });
      return ids;
    } catch (error) {
      logLocalServerPerformance("matjark_store_popular_ids_query", {
        outcome: "failed",
        queryMs: Number((performance.now() - queryStartedAt).toFixed(1)),
        logicalSupabaseCalls: 1,
        errorCode: error && typeof error === "object" && "code" in error ? String(error.code) : null,
        errorName: error instanceof Error ? error.name : "unknown",
        supabaseRequests: tracker?.snapshot().requests ?? null,
      });
      throw error;
    }
  },
  ["storefront-best-selling-v2", supabaseConfigFingerprint],
  { revalidate: 60, tags: ["storefront-best-selling"] },
);

export async function getCachedBestSellingProductIds(limit = 24) {
  if (!supabaseUrl || !supabaseKey) return { ids: [] as string[], failed: false };
  const result = await runPublicSupabaseRead(`storefront:best-selling:${limit}`, () => readBestSellingProductIds(limit));
  if (!result.ok) {
    if (result.shouldLog) console.warn("Popular storefront products request failed.", getSafeErrorDetails(result.error));
    return { ids: [] as string[], failed: true };
  }
  return { ids: result.value, failed: false };
}

// These are anonymous, public homepage shelves. Keep the short-lived cache
// separate from authenticated cart/checkout reads, which always fetch and
// validate current prices and availability from Supabase.
const readPublicProductShelf = unstable_cache(
  async (kind: PublicShelfKind): Promise<Product[]> => {
    const startedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    let query = db.from("products").select(PRODUCT_CARD_SELECT)
      .eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS);
    if (kind === "featured") query = query.eq("is_featured", true);
    if (kind === "discounts") query = query.not("discount_price", "is", null);

    try {
      const { data, error } = await query.order("created_at", { ascending: false })
        .order("id", { ascending: true }).limit(60)
        .abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
      if (error) throw error;
      const products = (data ?? []) as unknown as Product[];
      logLocalServerPerformance("matjark_store_product_shelf_query", {
        kind,
        outcome: "loaded",
        queryMs: Number((performance.now() - startedAt).toFixed(1)),
        logicalSupabaseCalls: 1,
        productCount: products.length,
        supabaseRequests: tracker?.snapshot().requests ?? null,
      });
      return products;
    } catch (error) {
      logLocalServerPerformance("matjark_store_product_shelf_query", {
        kind,
        outcome: "failed",
        queryMs: Number((performance.now() - startedAt).toFixed(1)),
        logicalSupabaseCalls: 1,
        errorCode: error && typeof error === "object" && "code" in error ? String(error.code) : null,
        errorName: error instanceof Error ? error.name : "unknown",
        supabaseRequests: tracker?.snapshot().requests ?? null,
      });
      throw error;
    }
  },
  ["storefront-public-product-shelves-v1", supabaseConfigFingerprint],
  { revalidate: 30, tags: ["storefront-public-product-shelves"] },
);

export async function getCachedPublicProductShelf(kind: PublicShelfKind) {
  if (!supabaseUrl || !supabaseKey) return { products: [] as Product[], failed: true, error: null, shouldLog: false };
  const result = await runPublicSupabaseRead(`storefront:products:${kind}`, () => readPublicProductShelf(kind));
  return result.ok
    ? { products: result.value, failed: false, error: null, shouldLog: false }
    : { products: [] as Product[], failed: true, error: result.error, shouldLog: result.shouldLog };
}

const readPopularProductDetails = unstable_cache(
  async (orderedIds: string[]): Promise<Product[]> => {
    const startedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    const { data, error } = await db.from("products").select(PRODUCT_CARD_SELECT)
      .in("id", orderedIds).eq("is_available", true)
      .eq("vendor.status", PUBLISHED_VENDOR_STATUS)
      .abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
    if (error) throw error;
    const products = (data ?? []) as unknown as Product[];
    logLocalServerPerformance("matjark_store_popular_details_query", {
      outcome: "loaded",
      queryMs: Number((performance.now() - startedAt).toFixed(1)),
      logicalSupabaseCalls: 1,
      productCount: products.length,
      supabaseRequests: tracker?.snapshot().requests ?? null,
    });
    return products;
  },
  ["storefront-popular-product-details-v1", supabaseConfigFingerprint],
  { revalidate: 30, tags: ["storefront-public-product-shelves"] },
);

export async function getCachedPopularProductDetails(orderedIds: string[]) {
  if (!orderedIds.length) return { products: [] as Product[], failed: false, error: null, shouldLog: false };
  const result = await runPublicSupabaseRead("storefront:products:popular-details", () => readPopularProductDetails(orderedIds));
  return result.ok
    ? { products: result.value, failed: false, error: null, shouldLog: false }
    : { products: [] as Product[], failed: true, error: result.error, shouldLog: result.shouldLog };
}

const readHomepageBanners = unstable_cache(
  async (): Promise<Banner[]> => {
    const startedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    const now = new Date().toISOString();
    const { data, error } = await db.from("banners")
      .select("id,title,image_desktop,image_mobile,target_url,display_duration_seconds")
      .eq("is_active", true)
      .or(`starts_at.is.null,starts_at.lte.${now}`)
      .or(`ends_at.is.null,ends_at.gt.${now}`)
      .order("sort_order").order("id").limit(100)
      .abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
    if (error) throw error;
    const banners = (data ?? []) as Banner[];
    logLocalServerPerformance("matjark_store_banners_query", {
      outcome: "loaded",
      queryMs: Number((performance.now() - startedAt).toFixed(1)),
      logicalSupabaseCalls: 1,
      bannerCount: banners.length,
      supabaseRequests: tracker?.snapshot().requests ?? null,
    });
    return banners;
  },
  ["storefront-homepage-banners-v1", supabaseConfigFingerprint],
  { revalidate: 10, tags: ["storefront-homepage-banners"] },
);

export async function getCachedHomepageBanners() {
  if (!supabaseUrl || !supabaseKey) return { banners: [] as Banner[], failed: true, error: null, shouldLog: false };
  const result = await runPublicSupabaseRead("storefront:banners", readHomepageBanners);
  return result.ok
    ? { banners: result.value, failed: false, error: null, shouldLog: false }
    : { banners: [] as Banner[], failed: true, error: result.error, shouldLog: result.shouldLog };
}

const readGlobalProductShelf = unstable_cache(
  async (): Promise<Product[]> => {
    const startedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    const { data, error } = await db.from("products")
      .select("id,slug,name,description,images,price,discount_price,in_stock,vendor_id,category_id,created_at,catalog_scope,global_eta_days_min,global_eta_days_max,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)")
      .eq("catalog_scope", "global").eq("is_available", true)
      .order("created_at", { ascending: false }).order("id", { ascending: true }).limit(10)
      .abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
    if (error) throw error;
    const products = (data ?? []) as unknown as Product[];
    logLocalServerPerformance("matjark_store_global_products_query", {
      outcome: "loaded",
      queryMs: Number((performance.now() - startedAt).toFixed(1)),
      logicalSupabaseCalls: 1,
      productCount: products.length,
      supabaseRequests: tracker?.snapshot().requests ?? null,
    });
    return products;
  },
  ["storefront-global-products-home-v1", supabaseConfigFingerprint],
  { revalidate: 30, tags: ["storefront-global-products"] },
);

export async function getCachedGlobalProductShelf() {
  if (!supabaseUrl || !supabaseKey) return { ok: false as const, value: [] as Product[], error: null, shouldLog: false };
  const result = await runPublicSupabaseRead("storefront:global-products:home", readGlobalProductShelf);
  return result.ok
    ? { ok: true as const, value: result.value, error: null, shouldLog: false }
    : { ok: false as const, value: [] as Product[], error: result.error, shouldLog: result.shouldLog };
}
