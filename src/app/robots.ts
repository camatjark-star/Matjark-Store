import type { MetadataRoute } from "next";
import { getPublicSeoSettings } from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const { indexing } = await getPublicSeoSettings();
  if (!indexing) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/account/", "/merchant/", "/admin/", "/login", "/register", "/reset-password"] }], sitemap: `${base}/sitemap.xml` };
}

