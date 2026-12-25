import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCachedBestSellingProductIds, getCachedStorefrontCategories } from "@/lib/storefront-cache";
import { localized, safeRemoteImage, type Product } from "@/lib/marketplace";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { ProductSection } from "./product-section";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { diversifyProducts } from "@/lib/product-diversity";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { PUBLIC_SUPABASE_READ_TIMEOUT_MS, runPublicSupabaseRead } from "@/lib/supabase/public-read-limits";

export async function StorefrontCategories() {
  const { categories, failed } = await getCachedStorefrontCategories();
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
  const db = await createClient();
  let products: Product[] = [];
  let failed = false;
  if (kind === "popular") {
    const { ids: orderedIds, failed: idsFailed } = await getCachedBestSellingProductIds(24);
    failed = idsFailed;
    if (orderedIds.length) {
      const result = await runPublicSupabaseRead("storefront:products:popular-details", async () => {
        const { data, error } = await db.from("products").select(PRODUCT_CARD_SELECT).in("id", orderedIds).eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS).abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
        if (error) throw error;
        return (data ?? []) as unknown as Product[];
      });
      if (!result.ok) {
        if (result.shouldLog) console.warn("Popular storefront product details request failed.", getSafeErrorDetails(result.error));
        failed = true;
      } else {
        const byId = new Map(result.value.map(product => [product.id, product]));
        products = orderedIds.map(id => byId.get(id)).filter((product): product is Product => Boolean(product));
      }
    }
  } else {
    let query = db.from("products").select(PRODUCT_CARD_SELECT).eq("is_available", true).eq("vendor.status", PUBLISHED_VENDOR_STATUS);
    if (kind === "featured") query = query.eq("is_featured", true);
    if (kind === "discounts") query = query.not("discount_price", "is", null);
    const result = await runPublicSupabaseRead(`storefront:products:${kind}`, async () => {
      const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: true }).limit(60).abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
      if (error) throw error;
      return (data ?? []) as unknown as Product[];
    });
    if (!result.ok) {
      if (result.shouldLog) console.warn("Storefront product shelf request failed.", { kind, ...getSafeErrorDetails(result.error) });
      failed = true;
    } else {
      products = result.value.filter(product => kind !== "discounts" || (Number(product.discount_price) > 0 && Number(product.discount_price) < Number(product.price)));
    }
  }
  products = diversifyProducts(products, 10);
  const config = shelfConfig[kind];
  return <ProductSection title={config.title} eyebrow={config.eyebrow} products={products} href={config.href} failed={failed}/>;
}
