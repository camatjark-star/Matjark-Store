import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Banner } from "@/lib/marketplace";
import { BannerCarousel } from "@/components/storefront/banner-carousel";
import { StorefrontCategories, StorefrontGlobalProductsShelf, StorefrontProductShelf } from "@/components/storefront/storefront-sections";
import type { Metadata } from "next";
import { getPublicSeoSettings } from "@/lib/seo";
import { ArrowLeft, Recycle } from "lucide-react";
import { t } from "@/i18n";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { PUBLIC_SUPABASE_READ_TIMEOUT_MS, runPublicSupabaseRead } from "@/lib/supabase/public-read-limits";
import { logLocalServerPerformance, logLocalSupabasePerformance, monotonicNow } from "@/lib/performance-diagnostics";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const startedAt = monotonicNow();
  const seo = await getPublicSeoSettings();
  logLocalServerPerformance("matjark_store_metadata", {
    outcome: "loaded_or_defaulted",
    settingsLookupMs: Number((monotonicNow() - startedAt).toFixed(1)),
  });
  return { title: { absolute: seo.title }, description: seo.description, alternates: { canonical: "/store" } };
}

export default function HomePage() {
  return <>
    <Suspense fallback={<BannerSkeleton/>}><HomepageBanners/></Suspense>
    <section className="mx-auto max-w-7xl px-4 pt-5 lg:px-8"><Link href="/used-market" className="group flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 transition hover:border-[var(--brand-green)] sm:p-6"><span className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-[#749a37]"><Recycle size={21}/></span><span><strong className="block font-extrabold">{t("usedMarket.homePromoTitle")}</strong><span className="mt-1 block text-sm text-[var(--muted)]">{t("usedMarket.homePromoText")}</span></span></span><span className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-4 py-2.5 text-sm font-extrabold text-[#24300e]">{t("usedMarket.homePromoLink")}<ArrowLeft size={16}/></span></Link></section>
    <Suspense fallback={<CategorySkeleton/>}><StorefrontCategories/></Suspense>
    <Suspense fallback={<ShelfSkeleton/>}><StorefrontProductShelf kind="featured"/></Suspense>
    <Suspense fallback={<ShelfSkeleton/>}><StorefrontProductShelf kind="popular"/></Suspense>
    <Suspense fallback={<ShelfSkeleton/>}><StorefrontProductShelf kind="latest"/></Suspense>
    <Suspense fallback={<ShelfSkeleton/>}><StorefrontProductShelf kind="discounts"/></Suspense>
    <Suspense fallback={<ShelfSkeleton/>}><StorefrontGlobalProductsShelf/></Suspense>
  </>;
}

async function HomepageBanners() {
  let banners: Banner[] = [];
  let failed = false;
  const queryStartedAt = monotonicNow();
  const result = await runPublicSupabaseRead("storefront:banners", async () => {
    const db = await createClient();
    const now = new Date().toISOString();
    const {data,error}=await db.from("banners").select("id,title,image_desktop,image_mobile,target_url,display_duration_seconds").eq("is_active",true).or(`starts_at.is.null,starts_at.lte.${now}`).or(`ends_at.is.null,ends_at.gt.${now}`).order("sort_order").order("id").limit(100).abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
    if (error) throw error;
    return { banners: (data ?? []) as Banner[], db };
  });
  const db = result.ok ? result.value.db : null;
  logLocalSupabasePerformance("matjark_store_banners", db, {
    outcome: result.ok ? "loaded" : "failed_or_cooldown",
    queryMs: Number((monotonicNow() - queryStartedAt).toFixed(1)),
    logicalSupabaseCalls: result.ok || result.shouldLog ? 1 : 0,
    bannerCount: result.ok ? result.value.banners.length : null,
    errorCode: result.ok ? null : (result.error as { code?: string } | undefined)?.code ?? null,
  });
  if (!result.ok) {
    if (result.shouldLog) console.warn("Failed to load homepage banners.", getSafeErrorDetails(result.error));
    failed = true;
  } else banners = result.value.banners;
  if (failed) return <section role="status" aria-label="العروض" className="mx-auto mt-5 max-w-7xl px-4 lg:mt-8 lg:px-8"><div className="grid aspect-[1.35/1] place-items-center rounded-3xl border border-dashed border-[var(--line)] bg-[var(--surface)] text-sm text-[var(--muted)] sm:aspect-[2.8/1]">تعذر تحميل العروض حالياً.</div></section>;
  return <BannerCarousel banners={banners}/>;
}

function BannerSkeleton(){return <section aria-label="تحميل العروض" className="mx-auto mt-5 max-w-7xl px-4 lg:mt-8 lg:px-8"><div className="aspect-[1.35/1] animate-pulse rounded-3xl bg-[var(--surface-muted)] sm:aspect-[2.8/1]"/></section>}
function CategorySkeleton(){return <section aria-label="تحميل الأقسام" className="mx-auto max-w-7xl px-4 py-7 lg:px-8"><div className="h-7 w-48 animate-pulse rounded bg-[var(--surface-muted)]"/><div className="mt-4 flex gap-3">{Array.from({length:6},(_,i)=><div key={i} className="h-28 w-28 shrink-0 animate-pulse rounded-2xl bg-[var(--surface-muted)]"/>)}</div></section>}
function ShelfSkeleton(){return <section aria-label="تحميل المنتجات" className="mx-auto max-w-7xl px-4 py-7 lg:px-8"><div className="h-7 w-56 animate-pulse rounded bg-[var(--surface-muted)]"/><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{Array.from({length:5},(_,i)=><div key={i} className="aspect-[.78] animate-pulse rounded-2xl bg-[var(--surface-muted)]"/>)}</div></section>}
