import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createSupabaseFetchTracker, logServerPerformance } from "@/lib/performance-diagnostics";
import { SITE_ORIGIN } from "@/lib/site";
export { SITE_ORIGIN };

export type PublicSeoSettings = {
  title: string;
  description: string;
  og_image: string;
  keywords: string;
  indexing: boolean;
};

export type PublicPlatformSettings = {
  app_name: string;
  description: string;
  logo_url: string;
  icon_url: string;
  seo: PublicSeoSettings;
  contact: {
    phone: string;
    whatsapp: string;
    email: string;
    facebook: string;
    instagram: string;
    tiktok: string;
    address: string;
    working_hours: string;
  };
};

export const DEFAULT_PUBLIC_SEO: PublicSeoSettings = {
  title: "متجرك | Matjark",
  description: "اكتشف وتسوق من المتاجر المحلية في مكان واحد مع متجرك.",
  og_image: "/images/branding/social-preview.png",
  keywords: "متاجر، منتجات، تسوق",
  indexing: true,
};

export const DEFAULT_PUBLIC_PLATFORM: PublicPlatformSettings = {
  app_name: "متجرك",
  description: "سوق يجمعك بالمتاجر المحلية في مكان واحد.",
  logo_url: "/brand/logo-full.png",
  icon_url: "/icons/icon-192x192.png",
  seo: DEFAULT_PUBLIC_SEO,
  contact: {
    phone: "",
    whatsapp: "",
    email: "",
    facebook: "",
    instagram: "",
    tiktok: "",
    address: "",
    working_hours: "",
  },
};

const readPublicPlatformSettings = unstable_cache(
  async (url: string, key: string): Promise<Partial<PublicPlatformSettings>> => {
    const startedAt = performance.now();
    const tracker = process.env.MATJARK_PERF_DIAGNOSTICS === "1" ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    const { data, error } = await db.rpc("get_public_platform_settings");
    logServerPerformance("matjark_public_platform_settings", {
      requestCount: 1,
      durationMs: Number((performance.now() - startedAt).toFixed(1)),
      supabaseRequests: tracker?.snapshot() ?? null,
      outcome: error ? "failed" : "loaded",
      errorCode: error?.code ?? null,
    });
    if (error) throw error;
    if (!data || typeof data !== "object") throw new Error("Public platform settings are unavailable.");
    return data as Partial<PublicPlatformSettings>;
  },
  ["public-platform-settings-v1"],
  { revalidate: 3600, tags: ["public-platform-settings"] },
);

export const getPublicPlatformSettings = cache(async (): Promise<PublicPlatformSettings> => {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return DEFAULT_PUBLIC_PLATFORM;
    const row = await readPublicPlatformSettings(url, key);
    const seo = row.seo && typeof row.seo === "object" ? row.seo : DEFAULT_PUBLIC_SEO;
    const contact = row.contact && typeof row.contact === "object" ? row.contact : DEFAULT_PUBLIC_PLATFORM.contact;
    return {
      app_name: typeof row.app_name === "string" && row.app_name.trim() ? row.app_name.trim().slice(0, 120) : DEFAULT_PUBLIC_PLATFORM.app_name,
      description: typeof row.description === "string" && row.description.trim() ? row.description.trim().slice(0, 500) : DEFAULT_PUBLIC_PLATFORM.description,
      logo_url: typeof row.logo_url === "string" && row.logo_url.trim() ? row.logo_url.trim().slice(0, 500) : DEFAULT_PUBLIC_PLATFORM.logo_url,
      icon_url: typeof row.icon_url === "string" && row.icon_url.trim() ? row.icon_url.trim().slice(0, 500) : DEFAULT_PUBLIC_PLATFORM.icon_url,
      seo: {
        title: typeof seo.title === "string" && seo.title.trim() ? seo.title.trim().slice(0, 120) : DEFAULT_PUBLIC_SEO.title,
        description: typeof seo.description === "string" && seo.description.trim() ? seo.description.trim().slice(0, 320) : DEFAULT_PUBLIC_SEO.description,
        og_image: typeof seo.og_image === "string" && seo.og_image.trim() ? seo.og_image.trim().slice(0, 500) : DEFAULT_PUBLIC_SEO.og_image,
        keywords: typeof seo.keywords === "string" ? seo.keywords.trim().slice(0, 500) : DEFAULT_PUBLIC_SEO.keywords,
        indexing: typeof seo.indexing === "boolean" ? seo.indexing : DEFAULT_PUBLIC_SEO.indexing,
      },
      contact: {
        phone: typeof contact.phone === "string" ? contact.phone.trim().slice(0, 100) : "",
        whatsapp: typeof contact.whatsapp === "string" ? contact.whatsapp.trim().slice(0, 100) : "",
        email: typeof contact.email === "string" ? contact.email.trim().slice(0, 160) : "",
        facebook: typeof contact.facebook === "string" ? contact.facebook.trim().slice(0, 500) : "",
        instagram: typeof contact.instagram === "string" ? contact.instagram.trim().slice(0, 500) : "",
        tiktok: typeof contact.tiktok === "string" ? contact.tiktok.trim().slice(0, 500) : "",
        address: typeof contact.address === "string" ? contact.address.trim().slice(0, 500) : "",
        working_hours: typeof contact.working_hours === "string" ? contact.working_hours.trim().slice(0, 500) : "",
      },
    };
  } catch (error) {
    const errorCode = error && typeof error === "object" && "code" in error ? String(error.code) : null;
    console.error("Failed to load public platform settings; using defaults.", {
      errorName: error instanceof Error ? error.name : "unknown",
      errorCode,
    });
    return DEFAULT_PUBLIC_PLATFORM;
  }
});

export async function getPublicSeoSettings(): Promise<PublicSeoSettings> {
  return (await getPublicPlatformSettings()).seo;
}
