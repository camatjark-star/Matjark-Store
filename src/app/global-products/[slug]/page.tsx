import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, localized, safeRemoteImage, type Product } from "@/lib/marketplace";
import { ProductPurchase } from "@/components/storefront/product-purchase";
import { ProductCard } from "@/components/storefront/product-card";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تفاصيل منتج عالمي" };

export default async function GlobalProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = await createClient();
  let productQuery = db.from("products").select("id,slug,name,description,images,price,discount_price,in_stock,specifications,vendor_id,category_id,created_at,catalog_scope,global_eta_days_min,global_eta_days_max,global_return_policy,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)")
    .eq("catalog_scope", "global").eq("is_available", true);
  productQuery = /^[0-9a-f-]{36}$/i.test(slug) ? productQuery.eq("id", slug) : productQuery.eq("slug", slug);
  const { data, error } = await productQuery.maybeSingle();
  if (error) {
    console.error("Could not load global product details", getSafeErrorDetails(error));
    return <main dir="rtl" className="mx-auto max-w-5xl px-4 py-8"><p role="alert" className="rounded-2xl bg-orange-50 p-5 text-orange-900">تعذر تحميل تفاصيل المنتج الآن.</p></main>;
  }
  if (!data) notFound();
  const product = data as unknown as Product;
  const images = (Array.isArray(product.images) ? product.images : []).map(value => typeof value === "string" ? safeRemoteImage(value) : null).filter((value): value is string => Boolean(value)).slice(0, 8);
  const specifications = getPublicSpecifications(product.specifications);
  const policy = product.global_return_policy && typeof product.global_return_policy === "object" ? product.global_return_policy as Record<string, unknown> : {};
  const relatedResult = product.category_id ? await db.from("products")
    .select("id,slug,name,description,images,price,discount_price,in_stock,vendor_id,category_id,created_at,catalog_scope,global_eta_days_min,global_eta_days_max,variants:product_variants_public(id,name,price_delta,is_available,is_default,sort_order)")
    .eq("catalog_scope", "global").eq("is_available", true).eq("category_id", product.category_id).neq("id", product.id)
    .order("created_at", { ascending: false }).limit(8) : { data: [], error: null };
  if (relatedResult.error) console.error("Could not load related global products", getSafeErrorDetails(relatedResult.error));
  const related = (relatedResult.data ?? []) as unknown as Product[];
  return <main dir="rtl" className="mx-auto max-w-7xl px-4 py-6 sm:py-9 lg:px-8">
    <nav aria-label="مسار التنقل" className="mb-5 text-sm text-[var(--muted)]"><Link href="/global-products" className="hover:text-[var(--brand-orange)]">منتجات عالمية</Link><span aria-hidden="true"> / </span><span>{localized(product.name)}</span></nav>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,.9fr)] lg:gap-10">
      <section aria-label="صور المنتج" className="grid content-start gap-3">{images.length ? <><div className="relative aspect-square overflow-hidden rounded-3xl bg-[var(--surface)]">{images[0] ? <Image src={images[0]} alt={localized(product.name)} fill priority sizes="(max-width:1024px) 100vw,55vw" className="object-contain"/> : null}</div>{images.length > 1 ? <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">{images.slice(1).map((image,index)=><div key={`${image}-${index}`} className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)]"><Image src={image} alt={`${localized(product.name)} ${index+2}`} fill sizes="100px" className="object-cover"/></div>)}</div> : null}</> : <div className="grid aspect-square place-items-center rounded-3xl bg-[var(--surface)] text-sm text-[var(--muted)]">لا توجد صور متاحة لهذا المنتج.</div>}</section>
      <section className="min-w-0">
        <p className="text-sm font-bold text-[#749a37]">منتجات عالمية · توريد دولي</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">{localized(product.name)}</h1>
        <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[var(--muted)]">{localized(product.description) || "تفاصيل المنتج ستظهر هنا بعد مراجعتها."}</p>
        {specifications.length ? <section aria-labelledby="global-product-specifications" className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 id="global-product-specifications" className="font-bold">المواصفات</h2><dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">{specifications.map(specification => <div key={specification.label} className="flex justify-between gap-3 border-b border-[var(--line)] pb-2"><dt className="text-[var(--muted)]">{specification.label}</dt><dd className="text-left font-semibold">{specification.value}</dd></div>)}</dl></section> : null}
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><ProductPurchase product={product}/></div>
        <div className="mt-4 grid gap-3 rounded-2xl bg-[#eef5df] p-4 text-sm">
          <p className="flex items-center justify-between gap-3"><span className="font-bold">مدة الشحن الدولية</span><span>{product.global_eta_days_min ?? "—"}–{product.global_eta_days_max ?? "—"} يومًا</span></p>
          <p className="text-xs leading-6 text-[var(--muted)]">المدة المتوقعة تقريبية وتعتمد على المورد والناقل والجمارك. لا يُستخدم سائقو التوصيل المحليون لهذا المسار.</p>
          {localized((policy.ar as string | undefined) ?? (policy.en as string | undefined) ?? null) ? <div className="border-t border-[#dce7c8] pt-3"><p className="font-bold">سياسة الإرجاع</p><p className="mt-1 whitespace-pre-wrap leading-6 text-[var(--muted)]">{localized((policy.ar as string | undefined) ?? (policy.en as string | undefined) ?? null)}</p></div> : null}
          <p className="border-t border-[#dce7c8] pt-3 text-xs leading-6 text-[var(--muted)]">السعر المعروض يشمل تكاليف التوريد والرسوم المعروفة التي اعتمدتها الإدارة وقت النشر. لا تعرض الصفحة تكلفة المورد أو بيانات حسابه.</p>
        </div>
        <Link href="/global-products" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-bold">العودة إلى المنتجات العالمية</Link>
      </section>
    </div>
    {relatedResult.error ? <p role="status" className="mt-10 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل المقترحات الآن. ما زالت بيانات المنتج الرئيسية متاحة.</p> : related.length ? <section aria-labelledby="global-related-title" className="mt-12"><h2 id="global-related-title" className="mb-4 text-xl font-black">منتجات عالمية مقترحة من التصنيف نفسه</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{related.map(item=><ProductCard key={item.id} product={item}/>)}</div></section> : null}
    <span className="sr-only">السعر الحالي {formatPrice(Number(product.price))}</span>
  </main>;
}

const publicSpecificationLabels: Record<string, string> = {
  color: "اللون",
  colour: "اللون",
  "اللون": "اللون",
  size: "المقاس",
  "المقاس": "المقاس",
  material: "الخامة",
  "الخامة": "الخامة",
  brand: "العلامة التجارية",
  "العلامة التجارية": "العلامة التجارية",
  weight: "الوزن",
  "الوزن": "الوزن",
  dimensions: "الأبعاد",
  "الأبعاد": "الأبعاد",
  unit: "الوحدة",
  "الوحدة": "الوحدة",
};

function getPublicSpecifications(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, rawValue]) => {
    const label = publicSpecificationLabels[key.trim().toLocaleLowerCase()];
    if (!label || rawValue === null || rawValue === undefined || Array.isArray(rawValue)) return [];
    const text = typeof rawValue === "string" || typeof rawValue === "number"
      ? String(rawValue).trim()
      : typeof rawValue === "object"
        ? localized(rawValue as Record<string, string>)
        : "";
    return text ? [{ label, value: text }] : [];
  });
}
