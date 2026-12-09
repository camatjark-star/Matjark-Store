import { createClient } from "@/lib/supabase/server";

export type PublicSeoSettings = {
  title: string;
  description: string;
  og_image: string;
  keywords: string;
  indexing: boolean;
};

export const DEFAULT_PUBLIC_SEO: PublicSeoSettings = {
  title: "متجرك | Matjark",
  description: "اكتشف وتسوق من المتاجر المحلية في مكان واحد مع متجرك.",
  og_image: "/images/branding/social-preview.png",
  keywords: "متاجر، منتجات، تسوق",
  indexing: true,
};

export async function getPublicSeoSettings(): Promise<PublicSeoSettings> {
  try {
    const db = await createClient();
    const { data, error } = await db.rpc("get_public_seo_settings");
    if (error || !data || typeof data !== "object") return DEFAULT_PUBLIC_SEO;
    const row = data as Partial<PublicSeoSettings>;
    return {
      title: typeof row.title === "string" && row.title.trim() ? row.title.trim().slice(0, 120) : DEFAULT_PUBLIC_SEO.title,
      description: typeof row.description === "string" && row.description.trim() ? row.description.trim().slice(0, 320) : DEFAULT_PUBLIC_SEO.description,
      og_image: typeof row.og_image === "string" && row.og_image.trim() ? row.og_image.trim().slice(0, 500) : DEFAULT_PUBLIC_SEO.og_image,
      keywords: typeof row.keywords === "string" ? row.keywords.trim().slice(0, 500) : DEFAULT_PUBLIC_SEO.keywords,
      indexing: typeof row.indexing === "boolean" ? row.indexing : DEFAULT_PUBLIC_SEO.indexing,
    };
  } catch {
    return DEFAULT_PUBLIC_SEO;
  }
}
