import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import type { Category } from "@/lib/marketplace";

const readCategories = unstable_cache(
  async (url: string, key: string): Promise<Category[]> => {
    const db = createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order");
    if (error) throw error;
    return (data ?? []) as Category[];
  },
  ["storefront-categories-v1"],
  { revalidate: 300, tags: ["storefront-categories"] },
);

export async function getCachedStorefrontCategories() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { categories: [] as Category[], configured: false, failed: false };
  try {
    return { categories: await readCategories(url, key), configured: true, failed: false };
  } catch {
    return { categories: [] as Category[], configured: true, failed: true };
  }
}

const readBestSellingProductIds = unstable_cache(
  async (url: string, key: string, limit: number): Promise<string[]> => {
    const db = createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.rpc("get_best_selling_products", { p_limit: limit });
    if (error) throw error;
    return ((data ?? []) as { product_id: string }[])
      .map((row) => row.product_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
  },
  ["storefront-best-selling-v1"],
  { revalidate: 60, tags: ["storefront-best-selling"] },
);

export async function getCachedBestSellingProductIds(limit = 24) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [] as string[];
  try {
    return await readBestSellingProductIds(url, key, limit);
  } catch {
    return [] as string[];
  }
}
