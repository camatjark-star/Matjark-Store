import type { MetadataRoute } from "next";
import { getPublicSeoSettings, SITE_ORIGIN } from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { indexing } = await getPublicSeoSettings();
  if (!indexing) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{
      userAgent: "*",
      allow: "/",
      disallow: ["/account", "/merchant", "/admin", "/cart", "/checkout", "/login", "/register", "/forgot-password", "/reset-password", "/notifications", "/orders", "/favorites", "/search", "/used-market/my-listings", "/used-market/inquiries", "/used-market/new"],
    }],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}

