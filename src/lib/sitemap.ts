import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getPublicSeoSettings, SITE_ORIGIN } from "@/lib/seo";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import type { SitemapEntry } from "@/lib/sitemap-xml";
export { renderSitemapIndex, renderUrlSet, SITEMAP_URL_LIMIT } from "@/lib/sitemap-xml";

const PAGE_SIZE = 1_000;

function routeSegment(value: string) {
  return encodeURIComponent(value.trim());
}

function fixedEntries(): SitemapEntry[] {
  return ["/", "/store", "/products", "/categories", "/stores", "/used-market"]
    .map((path) => ({ url: `${SITE_ORIGIN}${path}` }));
}

export async function getPublicSitemapEntries(): Promise<SitemapEntry[]> {
  const { indexing } = await getPublicSeoSettings();
  if (!indexing) return [];

  const db = await createClient();
  const products: { id: string; slug: string | null; updated_at: string }[] = [];
  const categories: { slug: string; created_at: string }[] = [];
  const stores: { id: string; slug: string | null; created_at: string }[] = [];
  const usedListings: { id: string; updated_at: string }[] = [];
  const now = new Date().toISOString();

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const [productResult, localPlatformProductResult, globalProductResult, categoryResult, storeResult, usedResult] = await Promise.all([
      db.from("products").select("slug,id,updated_at,vendor:vendors!inner(status)").eq("catalog_scope", "local").eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).order("id").range(offset, offset + PAGE_SIZE - 1),
      db.from("products").select("slug,id,updated_at").eq("catalog_scope", "local").not("local_store_id", "is", null).eq("is_available", true).order("id").range(offset, offset + PAGE_SIZE - 1),
      db.from("products").select("slug,id,updated_at").eq("catalog_scope", "global").eq("is_available", true).order("id").range(offset, offset + PAGE_SIZE - 1),
      db.from("categories").select("slug,created_at").eq("is_active", true).not("slug", "is", null).order("id").range(offset, offset + PAGE_SIZE - 1),
      db.from("vendors").select("id,slug,created_at").eq("status", PUBLISHED_VENDOR_STATUS).order("id").range(offset, offset + PAGE_SIZE - 1),
      db.from("used_listings").select("id,updated_at").eq("status", "published").or(`expires_at.is.null,expires_at.gt.${now}`).order("id").range(offset, offset + PAGE_SIZE - 1),
    ]);
    const queryError = productResult.error ?? localPlatformProductResult.error ?? globalProductResult.error ?? categoryResult.error ?? storeResult.error ?? usedResult.error;
    if (queryError) throw new Error(`Could not load a complete public sitemap (${queryError.code ?? "query_error"}).`);

    products.push(...(productResult.data ?? []) as typeof products);
    products.push(...(localPlatformProductResult.data ?? []) as typeof products);
    products.push(...(globalProductResult.data ?? []) as typeof products);
    categories.push(...(categoryResult.data ?? []) as typeof categories);
    stores.push(...(storeResult.data ?? []) as typeof stores);
    usedListings.push(...(usedResult.data ?? []) as typeof usedListings);
    if ([productResult, localPlatformProductResult, globalProductResult, categoryResult, storeResult, usedResult].every((result) => (result.data?.length ?? 0) < PAGE_SIZE)) break;
  }

  const dynamicEntries: SitemapEntry[] = [
    ...products.map((product) => {
      const slug = product.slug?.trim();
      const routeValue = slug && slug.length <= 200 && !slug.includes("/") && slug !== "." && slug !== ".." ? slug : product.id;
      return { url: `${SITE_ORIGIN}/products/${routeSegment(routeValue)}`, lastModified: product.updated_at };
    }),
    ...categories.filter((category) => {
      const slug = category.slug?.trim();
      return Boolean(slug && slug.length <= 200 && !slug.includes("/") && slug !== "." && slug !== "..");
    }).map((category) => ({ url: `${SITE_ORIGIN}/categories/${routeSegment(category.slug.trim())}`, lastModified: category.created_at })),
    ...stores.map((store) => {
      const validSlug = store.slug?.trim() && /^[a-zA-Z0-9-]{1,100}$/.test(store.slug.trim()) ? store.slug.trim() : store.id;
      return { url: `${SITE_ORIGIN}/stores/${routeSegment(validSlug)}`, lastModified: store.created_at };
    }),
    ...usedListings.map((listing) => ({ url: `${SITE_ORIGIN}/used-market/${routeSegment(listing.id)}`, lastModified: listing.updated_at })),
  ];

  const unique = new Map<string, SitemapEntry>();
  for (const entry of [...fixedEntries(), ...dynamicEntries]) unique.set(entry.url, entry);
  return [...unique.values()];
}
