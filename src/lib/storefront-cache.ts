import "server-only";
import { createHash } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import type { Category } from "@/lib/marketplace";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { PUBLIC_SUPABASE_READ_TIMEOUT_MS, runPublicSupabaseRead } from "@/lib/supabase/public-read-limits";
import { createSupabaseFetchTracker, isPerformanceDiagnosticsEnabled, logLocalServerPerformance } from "@/lib/performance-diagnostics";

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
