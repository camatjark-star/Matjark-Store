import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createSupabaseFetchTracker, isPerformanceDiagnosticsEnabled, logLocalServerPerformance } from "@/lib/performance-diagnostics";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { PUBLIC_SUPABASE_FAILURE_COOLDOWN_MS, PUBLIC_SUPABASE_READ_TIMEOUT_MS } from "@/lib/supabase/public-read-limits";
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

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabaseConfigFingerprint = createHash("sha256")
  .update(`${supabaseUrl}\n${supabaseKey}`)
  .digest("hex");

const readPublicPlatformSettings = unstable_cache(
  async (): Promise<Partial<PublicPlatformSettings>> => {
    const startedAt = performance.now();
    const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
    const db = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    });
    try {
      const { data, error } = await db.rpc("get_public_platform_settings")
        .abortSignal(AbortSignal.timeout(PUBLIC_SUPABASE_READ_TIMEOUT_MS));
      if (error) throw error;
      if (!data || typeof data !== "object") throw new Error("Public platform settings are unavailable.");
      logLocalServerPerformance("matjark_public_platform_settings", {
        requestCount: 1,
        durationMs: Number((performance.now() - startedAt).toFixed(1)),
        supabaseRequests: tracker?.snapshot() ?? null,
        outcome: "loaded",
        errorCode: null,
      });
      return data as Partial<PublicPlatformSettings>;
    } catch (error) {
      logLocalServerPerformance("matjark_public_platform_settings", {
        requestCount: 1,
        durationMs: Number((performance.now() - startedAt).toFixed(1)),
        supabaseRequests: tracker?.snapshot() ?? null,
        outcome: "failed",
        errorCode: (error as { code?: string } | null)?.code ?? null,
      });
      throw error;
    }
  },
  ["public-platform-settings-v2", supabaseConfigFingerprint],
  { revalidate: 3600, tags: ["public-platform-settings"] },
);

// Metadata and layouts may request the same public settings concurrently.
// Share only the in-flight public read so an upstream timeout is paid once per
// server process/request burst; no user or session data enters this value.
let publicPlatformSettingsInFlight: Promise<PublicPlatformSettings> | null = null;
let publicPlatformSettingsRetryAfter = 0;

export const getPublicPlatformSettings = cache(async (): Promise<PublicPlatformSettings> => {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return DEFAULT_PUBLIC_PLATFORM;
  if (!supabaseUrl || !supabaseKey) {
    console.error("Public platform settings unavailable: NEXT_PUBLIC_SUPABASE_URL and publishable key are required.");
    return DEFAULT_PUBLIC_PLATFORM;
  }
  if (Date.now() < publicPlatformSettingsRetryAfter) return DEFAULT_PUBLIC_PLATFORM;
  if (publicPlatformSettingsInFlight) return publicPlatformSettingsInFlight;

  const loadSettings = (async (): Promise<PublicPlatformSettings> => {
    try {
      const row = await readPublicPlatformSettings();
      const seo = row.seo && typeof row.seo === "object" ? row.seo : DEFAULT_PUBLIC_SEO;
      const contact = row.contact && typeof row.contact === "object" ? row.contact : DEFAULT_PUBLIC_PLATFORM.contact;
      const missingCriticalFields = [
        ["app_name", row.app_name],
        ["logo_url", row.logo_url],
        ["seo.title", seo.title],
      ].filter(([, value]) => typeof value !== "string" || !value.trim()).map(([key]) => key);
      if (missingCriticalFields.length) console.warn("Public platform settings returned missing critical fields; using defaults.", { fields: missingCriticalFields });
      publicPlatformSettingsRetryAfter = 0;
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
      publicPlatformSettingsRetryAfter = Date.now() + PUBLIC_SUPABASE_FAILURE_COOLDOWN_MS;
      console.warn("Failed to load public platform settings; using defaults.", getSafeErrorDetails(error));
      return DEFAULT_PUBLIC_PLATFORM;
    }
  })();

  publicPlatformSettingsInFlight = loadSettings;
  try {
    return await loadSettings;
  } finally {
    if (publicPlatformSettingsInFlight === loadSettings) {
      publicPlatformSettingsInFlight = null;
    }
  }
});

export async function getPublicSeoSettings(): Promise<PublicSeoSettings> {
  return (await getPublicPlatformSettings()).seo;
}
