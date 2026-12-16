import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { getPublicSeoSettings } from "@/lib/seo";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";

const PAGE_SIZE = 1000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store";
  const { indexing } = await getPublicSeoSettings();
  if (!indexing) return [];
  const fixed: MetadataRoute.Sitemap = ["", "/store", "/products", "/categories", "/stores", "/about", "/contact", "/privacy.html", "/terms.html", "/faq", "/become-merchant"].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: "daily",
    priority: path ? 0.6 : 1,
  }));

  try {
    const db = await createClient();
    const products: { id: string; slug: string | null; updated_at: string }[] = [];
    const categories: { slug: string; created_at: string }[] = [];
    const stores: { id: string; slug: string | null; created_at: string }[] = [];

    for (let offset = 0; ; offset += PAGE_SIZE) {
      const [productResult, categoryResult, storeResult] = await Promise.all([
        db.from("products").select("slug,id,updated_at,vendor:vendors!inner(status)").eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).order("id").range(offset, offset + PAGE_SIZE - 1),
        db.from("categories").select("slug,created_at").eq("is_active", true).order("id").range(offset, offset + PAGE_SIZE - 1),
        db.from("vendors").select("id,slug,created_at").eq("status", PUBLISHED_VENDOR_STATUS).order("id").range(offset, offset + PAGE_SIZE - 1),
      ]);
      if (productResult.error || categoryResult.error || storeResult.error) throw new Error("Could not load the complete sitemap.");
      products.push(...(productResult.data ?? []) as typeof products);
      categories.push(...(categoryResult.data ?? []) as typeof categories);
      stores.push(...(storeResult.data ?? []) as typeof stores);
      if ((productResult.data?.length ?? 0) < PAGE_SIZE && (categoryResult.data?.length ?? 0) < PAGE_SIZE && (storeResult.data?.length ?? 0) < PAGE_SIZE) break;
    }

    return [
      ...fixed,
      ...products.map((product) => ({ url: `${base}/products/${product.slug || product.id}`, lastModified: product.updated_at, changeFrequency: "weekly" as const, priority: 0.7 })),
      ...categories.map((category) => ({ url: `${base}/categories/${category.slug}`, lastModified: category.created_at, changeFrequency: "weekly" as const, priority: 0.5 })),
      ...stores.map((store) => ({ url: `${base}/stores/${store.slug || store.id}`, lastModified: store.created_at, changeFrequency: "weekly" as const, priority: 0.6 })),
    ];
  } catch {
    return fixed;
  }
}
