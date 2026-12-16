import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_SELECT } from "@/lib/supabase/queries";
import { formatPrice, localized, productImage, safeRemoteImage, vendorName, type Product } from "@/lib/marketplace";
import { ProductCard } from "@/components/storefront/product-card";
import { ProductImagesGallery } from "@/components/storefront/product-images-gallery";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { canPurchaseProduct } from "@/lib/inventory";

export const dynamic = "force-dynamic";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validProductRouteValue = (value: string) => value.length > 0 && value.length <= 200 && !value.includes("/");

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
  const { slug: routeValue } = await params; const slug = getProductRouteValue(routeValue); const db = await createClient();
  const lookup = async (column: "id" | "slug") => db.from("products").select("name,description,images,vendor:vendors!inner(status)").eq(column, slug).eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).limit(1).maybeSingle();
  const { data, error } = await lookup(uuidPattern.test(slug) ? "id" : "slug");
  if (error) throw error;
  if (!data) return { title: "المنتج غير متاح" };
  const image = Array.isArray(data.images) ? data.images.find((value): value is string => typeof value === "string") : undefined;
  return { title: localized(data.name), description: localized(data.description), alternates: { canonical: `/products/${encodeURIComponent(slug)}` }, openGraph: { type: "website", title: localized(data.name), description: localized(data.description), images: image ? [image] : undefined } };
}
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug: routeValue } = await params; const slug = getProductRouteValue(routeValue); const db = await createClient();
  const lookup = async (column: "id" | "slug") => db.from("products").select(PRODUCT_SELECT).eq(column, slug).eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).limit(1).maybeSingle();
  const { data, error } = await lookup(uuidPattern.test(slug) ? "id" : "slug");
  if (error) throw error;
  if (!data) notFound();
  const product = data as unknown as Product;
  const photos = Array.isArray(product.images) ? product.images.flatMap((value, index) => { const src = typeof value === "string" ? safeRemoteImage(value) : null; return src ? [{ src, index }] : []; }) : [];
  const image = photos[0]?.src ?? productImage(product.images); const title = localized(product.name); const details = localized(product.description);
  const price = Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
  const vendor = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor;
  const available = canPurchaseProduct(vendor?.inventory_mode ?? "tracked", true, product.in_stock);
  const structured = { "@context": "https://schema.org", "@type": "Product", name: title, description: details, image: image ? [image] : undefined, offers: { "@type": "Offer", priceCurrency: "EGP", price, availability: available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} /><section className="mx-auto grid max-w-6xl gap-7 px-4 py-8 md:grid-cols-2 md:py-12">{photos.length ? <ProductImagesGallery productId={product.id} title={title} photos={photos} /> : <div className="grid aspect-square place-items-center rounded-3xl bg-[var(--surface)] text-sm text-[var(--muted)]">لا توجد صورة لهذا المنتج</div>}<div className="flex flex-col justify-center"><p className="text-sm font-bold text-[#749a37]">{vendorName(product.vendor)}</p><h1 className="mt-2 text-3xl font-black">{title}</h1><p className="mt-5 whitespace-pre-line text-sm leading-8 text-[var(--muted)]">{details || "لا يتوفر وصف إضافي لهذا المنتج."}</p><div className="mt-6 flex items-baseline gap-3"><strong className="text-2xl">{formatPrice(price)}</strong>{product.discount_price && product.discount_price < product.price ? <del className="text-[var(--muted)]">{formatPrice(Number(product.price))}</del> : null}</div><p className="mt-3 text-sm text-[var(--muted)]">{available ? "متوفر للطلب" : "نفد المخزون حالياً"}</p><div className="mt-5 max-w-sm"><ProductCard product={product} /></div></div></section></>;
}

