import { notFound } from "next/navigation";
import { cache } from "react";
import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_SELECT } from "@/lib/supabase/queries";
import { localized, productImage, productStoreName, safeRemoteImage, type Product } from "@/lib/marketplace";
import { ProductImagesGallery } from "@/components/storefront/product-images-gallery";
import { ProductPurchase } from "@/components/storefront/product-purchase";
import { getCartSourceIdentity } from "@/lib/catalog-purchase";
import { isCatalogProductAvailable } from "@/lib/inventory";
import { getEffectiveOptionPrice } from "@/lib/product-price-options";
import { ProductRelatedItems, ProductRelatedItemsLoading } from "@/components/storefront/product-related-items";

export const dynamic = "force-dynamic";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validProductRouteValue = (value: string) => value.length > 0 && value.length <= 200 && !value.includes("/");
const loadProduct = cache(async (slug: string) => {
  const db = await createClient();
  const column = uuidPattern.test(slug) ? "id" : "slug";
  return db.from("products").select(PRODUCT_SELECT).eq(column, slug).eq("is_available", true).limit(1).maybeSingle();
});

function getProductRouteValue(value: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch (error) {
    if (error instanceof URIError) notFound();
    throw error;
  }
  if (!validProductRouteValue(decoded)) notFound();
  return decoded;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug: routeValue } = await params;
  const slug = getProductRouteValue(routeValue);
  const { data, error } = await loadProduct(slug);
  if (error) throw error;
  if (!data) return { title: "المنتج غير متاح" };
  const image = Array.isArray(data.images) ? data.images.find((value): value is string => typeof value === "string") : undefined;
  return { title: localized(data.name), description: localized(data.description), alternates: { canonical: `/products/${encodeURIComponent(slug)}` }, openGraph: { type: "website", title: localized(data.name), description: localized(data.description), images: image ? [image] : undefined } };
}
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug: routeValue } = await params;
  const slug = getProductRouteValue(routeValue);
  const { data, error } = await loadProduct(slug);
  if (error) throw error;
  if (!data) notFound();
  const product = data as unknown as Product;
  const photos = Array.isArray(product.images) ? product.images.flatMap((value, index) => { const src = typeof value === "string" ? safeRemoteImage(value) : null; return src ? [{ src, index }] : []; }) : [];
  const image = photos[0]?.src ?? productImage(product.images); const title = localized(product.name); const details = localized(product.description);
  const activeVariants = (product.variants ?? []).filter((variant) => variant.is_available);
  const hasVariantCatalog = Boolean(product.variants?.length);
  const prices = activeVariants.map((variant) => getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta)));
  const price = prices.length ? Math.min(...prices) : Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
  const vendor = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor;
  const localStore = Array.isArray(product.local_store) ? product.local_store[0] : product.local_store;
  const identity = getCartSourceIdentity(product);
  const available = isCatalogProductAvailable({
    catalogScope: product.catalog_scope === "global" ? "global" : "local",
    inventoryMode: vendor?.inventory_mode ?? "tracked",
    isAvailable: product.is_available,
    inStock: product.in_stock,
    variants: product.variants,
  }) && (!hasVariantCatalog || activeVariants.length > 0);
  const storeCanOrder = identity?.kind === "global"
    || (identity?.kind === "merchant" && vendor?.status === "approved" && vendor.is_open === true)
    || (identity?.kind === "platform_local" && localStore?.status === "active");
  const structured = { "@context": "https://schema.org", "@type": "Product", name: title, description: details, image: image ? [image] : undefined, offers: { "@type": "Offer", priceCurrency: "EGP", price, availability: available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} /><section className="mx-auto grid max-w-6xl gap-7 px-4 py-8 md:grid-cols-2 md:py-12">{photos.length ? <ProductImagesGallery productId={product.id} title={title} photos={photos} /> : <div className="grid aspect-square place-items-center rounded-3xl bg-[var(--surface)] text-sm text-[var(--muted)]">لا توجد صورة لهذا المنتج</div>}<div className="flex flex-col justify-center"><p className="text-sm font-bold text-[#749a37]">{productStoreName(product)}</p><h1 className="mt-2 text-3xl font-black">{title}</h1><p className="mt-5 whitespace-pre-line text-sm leading-8 text-[var(--muted)]">{details || "لا يتوفر وصف إضافي لهذا المنتج."}</p><div className="mt-5 max-w-md">{storeCanOrder ? <ProductPurchase product={product} /> : <p className="rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]">المنتج غير متاح للطلب الآن.</p>}</div></div></section><Suspense fallback={<ProductRelatedItemsLoading />}><ProductRelatedItems productId={product.id} vendorId={product.vendor_id ?? ""} localStoreId={product.local_store_id ?? null} categoryId={product.category_id ?? null} /></Suspense></>;
}

