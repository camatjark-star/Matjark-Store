import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Banner, Category, Product } from "@/lib/marketplace";
import { localized, safeRemoteImage } from "@/lib/marketplace";
import { PRODUCT_SELECT } from "@/lib/supabase/queries";
import { BannerCarousel } from "@/components/storefront/banner-carousel";
import { ProductSection } from "@/components/storefront/product-section";
import type { Metadata } from "next";
import { getPublicSeoSettings } from "@/lib/seo";
import { ArrowLeft, Recycle } from "lucide-react";
import { t } from "@/i18n";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const seo = await getPublicSeoSettings();
  return { title: { absolute: seo.title }, description: seo.description, alternates: { canonical: "/store" } };
}

export default async function HomePage() {
  let banners:Banner[]=[];let categories:Category[]=[];let featured:Product[]=[];let latest:Product[]=[];let discounts:Product[]=[];let popular:Product[]=[];let allProducts:Product[]=[];let configured=true;let failed=false;
  try {
    const db=await createClient();
    const [b,c,f,n,d,s,all]=await Promise.all([
      db.from("banners").select("id,title,image_desktop,image_mobile,target_url").eq("is_active",true).order("sort_order").limit(6),
      db.from("categories").select("id,name,slug,image_url").eq("is_active",true).order("sort_order").limit(12),
      db.from("products").select(PRODUCT_SELECT).eq("is_featured",true).eq("is_available",true).eq("vendor.status","approved").eq("vendor.is_open",true).order("created_at",{ascending:false}).limit(10),
      db.from("products").select(PRODUCT_SELECT).eq("is_available",true).eq("vendor.status","approved").eq("vendor.is_open",true).order("created_at",{ascending:false}).limit(10),
      db.from("products").select(PRODUCT_SELECT).eq("is_available",true).eq("vendor.status","approved").eq("vendor.is_open",true).not("discount_price","is",null).order("created_at",{ascending:false}).limit(10),
      db.rpc("get_best_selling_products",{p_limit:10}),
      db.from("products").select(PRODUCT_SELECT).eq("is_available",true).eq("vendor.status","approved").eq("vendor.is_open",true).order("created_at",{ascending:false}).limit(10),
    ]);
    if(b.error||c.error||n.error||d.error||s.error||all.error||f.error)failed=true;
    banners=(b.data??[]) as Banner[];categories=(c.data??[]) as Category[];featured=(f.data??[]) as unknown as Product[];latest=(n.data??[]) as unknown as Product[];discounts=((d.data??[]) as unknown as Product[]).filter(product=>Number(product.discount_price)>0&&Number(product.discount_price)<Number(product.price));
    allProducts=(all.data??[]) as unknown as Product[];
    const ids=((s.data??[]) as {product_id:string}[]).map((row)=>row.product_id);
    if(ids.length){const{data}=await db.from("products").select(PRODUCT_SELECT).in("id",ids).eq("is_available",true).eq("vendor.status","approved").eq("vendor.is_open",true);const byId=new Map(((data??[]) as unknown as Product[]).map(row=>[row.id,row]));popular=ids.map((id)=>byId.get(id)).filter((x):x is Product=>Boolean(x));}
  } catch { configured=Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);failed=configured; }
  return <>
    {!configured?<div className="mx-auto max-w-7xl px-4 pt-5"><div role="status" className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">أكمل إعداد اتصال Supabase لعرض منتجات متجرك.</div></div>:null}
    <BannerCarousel banners={banners}/>
    <section className="mx-auto max-w-7xl px-4 pt-5 lg:px-8"><Link href="/used-market" className="group flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#e8efda] bg-gradient-to-l from-[#f7faef] to-white p-5 transition hover:border-[var(--brand-green)] sm:p-6"><span className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-[#749a37]"><Recycle size={21}/></span><span><strong className="block font-extrabold">{t("usedMarket.homePromoTitle")}</strong><span className="mt-1 block text-sm text-[var(--muted)]">{t("usedMarket.homePromoText")}</span></span></span><span className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-4 py-2.5 text-sm font-extrabold text-[#24300e]">{t("usedMarket.homePromoLink")}<ArrowLeft size={16}/></span></Link></section>
    <section className="mx-auto max-w-7xl px-4 py-7 lg:px-8"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold text-[#749a37]">اكتشف متجرك</p><h2 className="mt-1 text-xl font-black sm:text-2xl">تسوق حسب القسم</h2></div><Link href="/categories" className="text-sm font-extrabold text-[var(--brand-orange)]">كل الأقسام</Link></div>{categories.length?<div className="thin-scrollbar flex snap-x gap-3 overflow-x-auto pb-2">{categories.map(category=><Link href={`/categories/${category.slug}`} key={category.id} className="flex w-28 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border border-[var(--line)] bg-white p-3 text-center transition hover:border-[var(--brand-green)] sm:w-36 sm:p-4">{safeRemoteImage(category.image_url)?<Image src={safeRemoteImage(category.image_url)!} alt="" width={64} height={64} className="h-14 w-14 rounded-xl object-cover sm:h-16 sm:w-16"/>:<span className="grid h-14 w-14 place-items-center rounded-xl bg-[#eef5df] text-xl font-black text-[#749a37]">{localized(category.name).slice(0,1)}</span>}<span className="line-clamp-2 text-xs font-bold leading-5 sm:text-sm">{localized(category.name)}</span></Link>)}</div>:<EmptyState failed={failed} text="ستظهر الأقسام عند توفرها."/>}</section>
    {featured.length ? <ProductSection title="منتجات مميزة" eyebrow="اختيارات متجرك" products={featured}/> : null}
    <ProductSection title="الأكثر مبيعاً" eyebrow="اختيارات العملاء" products={popular}/>
    <ProductSection title="وصل حديثاً" eyebrow="اكتشف الجديد" products={latest} href="/products?sort=latest"/>
    <ProductSection title="عروض وخصومات" eyebrow="سعر مخفض من المنتج نفسه" products={discounts} href="/products?discount=true"/>
    <ProductSection title="جميع المنتجات" products={allProducts} href="/products"/>
    {failed?<div role="status" className="mx-auto mb-8 max-w-7xl px-4 text-center text-xs text-[var(--muted)]">تعذر تحميل بعض أقسام المتجر. حاول تحديث الصفحة.</div>:null}
  </>;
}

function EmptyState({failed,text}:{failed:boolean;text:string}){return <p className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--muted)]">{failed?"تعذر تحميل الأقسام حالياً.":text}</p>}
