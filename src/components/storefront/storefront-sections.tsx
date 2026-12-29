import Image from "next/image";
import Link from "next/link";
import { getCachedBestSellingProductIds, getCachedGlobalProductShelf, getCachedPopularProductDetails, getCachedPublicProductShelf, getCachedStorefrontCategories } from "@/lib/storefront-cache";
import { localized, safeRemoteImage, type Product } from "@/lib/marketplace";
import { ProductSection } from "./product-section";
import { ProductCard } from "./product-card";
import { diversifyProducts } from "@/lib/product-diversity";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { logLocalServerPerformance, monotonicNow } from "@/lib/performance-diagnostics";

export async function StorefrontCategories() {
  const startedAt = monotonicNow();
  const { categories, failed } = await getCachedStorefrontCategories();
  logLocalServerPerformance("matjark_store_categories", {
    outcome: failed ? "failed" : "loaded",
    cacheLookupMs: Number((monotonicNow() - startedAt).toFixed(1)),
    categoryCount: failed ? null : categories.length,
  });
  return <section className="mx-auto max-w-7xl px-4 py-7 lg:px-8"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold text-[#749a37]">اكتشف متجرك</p><h2 className="mt-1 text-xl font-black sm:text-2xl">تسوق حسب القسم</h2></div><Link href="/categories" className="text-sm font-bold text-[var(--brand-orange)]">كل الأقسام</Link></div>{failed?<p role="status" className="rounded-2xl border border-dashed border-[var(--line)] px-5 py-8 text-center text-sm text-[var(--muted)]">تعذر تحميل الأقسام الآن. حاول التحديث.</p>:categories.length?<div className="thin-scrollbar flex snap-x gap-3 overflow-x-auto pb-2">{categories.slice(0,12).map(category=><Link href={`/categories/${category.slug}`} key={category.id} className="flex w-28 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 text-center transition hover:border-[var(--brand-green)] sm:w-36 sm:p-4">{safeRemoteImage(category.image_url)?<Image src={safeRemoteImage(category.image_url)!} alt="" width={64} height={64} className="h-14 w-14 rounded-xl object-cover sm:h-16 sm:w-16"/>:<span className="grid h-14 w-14 place-items-center rounded-xl bg-[#eef5df] text-xl font-black text-[#749a37]">{localized(category.name).slice(0,1)}</span>}<span className="line-clamp-2 text-xs font-bold leading-5 sm:text-sm">{localized(category.name)}</span></Link>)}</div>:<p className="rounded-2xl border border-dashed border-[var(--line)] px-5 py-8 text-center text-sm text-[var(--muted)]">لا توجد أقسام منشورة الآن.</p>}</section>;
}

const shelfConfig = {
  featured: { title: "منتجات مميزة", eyebrow: "اختيارات متجرك", href: undefined },
  popular: { title: "الأكثر مبيعاً", eyebrow: "اختيارات العملاء", href: undefined },
  latest: { title: "وصل حديثاً", eyebrow: "اكتشف الجديد", href: "/products?sort=latest" },
  discounts: { title: "عروض وخصومات", eyebrow: "سعر مخفض من المنتج نفسه", href: "/products?discount=true" },
} as const;
type ShelfKind = keyof typeof shelfConfig;

export async function StorefrontProductShelf({ kind }: { kind: ShelfKind }) {
  let products: Product[] = [];
  let failed = false;
  if (kind === "popular") {
    const idsStartedAt = monotonicNow();
    const { ids: orderedIds, failed: idsFailed } = await getCachedBestSellingProductIds(24);
    logLocalServerPerformance("matjark_store_popular_ids", {
      outcome: idsFailed ? "failed" : "loaded",
      cacheLookupMs: Number((monotonicNow() - idsStartedAt).toFixed(1)),
      idCount: idsFailed ? null : orderedIds.length,
    });
    failed = idsFailed;
    if (orderedIds.length) {
      const detailsStartedAt = monotonicNow();
      const result = await getCachedPopularProductDetails(orderedIds);
      logLocalServerPerformance("matjark_store_popular_details_cache", {
        outcome: result.failed ? "failed_or_cooldown" : "loaded",
        cacheLookupMs: Number((monotonicNow() - detailsStartedAt).toFixed(1)),
        productCount: result.failed ? null : result.products.length,
        errorCode: result.error && typeof result.error === "object" && "code" in result.error ? String(result.error.code) : null,
      });
      if (result.failed) {
        if (result.shouldLog) {
          console.warn("Popular storefront product details request failed.", getSafeErrorDetails(result.error));
        }
        failed = true;
      } else {
        const byId = new Map(result.products.map(product => [product.id, product]));
        products = orderedIds.map(id => byId.get(id)).filter((product): product is Product => Boolean(product));
      }
    }
  } else {
    const queryStartedAt = monotonicNow();
    const result = await getCachedPublicProductShelf(kind);
    logLocalServerPerformance("matjark_store_product_shelf_cache", {
      kind,
      outcome: result.failed ? "failed_or_cooldown" : "loaded",
      cacheLookupMs: Number((monotonicNow() - queryStartedAt).toFixed(1)),
      productCount: result.failed ? null : result.products.length,
      errorCode: result.error && typeof result.error === "object" && "code" in result.error ? String(result.error.code) : null,
    });
    if (result.failed) {
      if (result.shouldLog) console.warn("Storefront product shelf request failed.", { kind, ...getSafeErrorDetails(result.error) });
      failed = true;
    } else {
      products = result.products.filter(product => kind !== "discounts" || (Number(product.discount_price) > 0 && Number(product.discount_price) < Number(product.price)));
    }
  }
  const transformStartedAt = monotonicNow();
  products = diversifyProducts(products, 10);
  const productTransformMs = Number((monotonicNow() - transformStartedAt).toFixed(1));
  logLocalServerPerformance("matjark_store_product_transform", { kind, productTransformMs, productCount: products.length });
  const config = shelfConfig[kind];
  return <ProductSection title={config.title} eyebrow={config.eyebrow} products={products} href={config.href} failed={failed}/>;
}

export async function StorefrontGlobalProductsShelf() {
  const startedAt = monotonicNow();
  const result = await getCachedGlobalProductShelf();
  logLocalServerPerformance("matjark_store_global_products_cache", {
    outcome: result.ok ? "loaded" : "failed_or_cooldown",
    cacheLookupMs: Number((monotonicNow() - startedAt).toFixed(1)),
    productCount: result.ok ? result.value.length : null,
    errorCode: result.ok ? (null) : (result.error as { code?: string } | undefined)?.code ?? null,
  });
  if (!result.ok) {
    if (result.shouldLog) console.warn("Global storefront products request failed.", getSafeErrorDetails(result.error));
    return <section role="status" aria-label="منتجات عالمية" className="mx-auto max-w-7xl px-4 py-7 lg:px-8"><p className="rounded-2xl border border-dashed border-[var(--line)] p-6 text-center text-sm text-[var(--muted)]">تعذر تحميل المنتجات العالمية الآن.</p></section>;
  }
  if (!result.value.length) return null;
  return <section aria-labelledby="global-products-heading" className="mx-auto max-w-7xl px-4 py-7 lg:px-8">
    <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-xs font-bold text-[#749a37]">اختيارات من أسواق العالم</p><h2 id="global-products-heading" className="mt-1 text-xl font-black sm:text-2xl">منتجات عالمية</h2><p className="mt-1 text-sm text-[var(--muted)]">منتجات توريد دولي مع مدة شحن متوقعة واضحة.</p></div><Link href="/global-products" className="shrink-0 text-sm font-bold text-[var(--brand-orange)]">عرض الكل</Link></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{result.value.map(product => <ProductCard key={product.id} product={product}/>)}</div>
  </section>;
}
