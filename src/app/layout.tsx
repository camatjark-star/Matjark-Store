import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { getPublicPlatformSettings, getPublicSeoSettings } from "@/lib/seo";
import { DEFAULT_LOCALE, directionFor } from "@/i18n";
import { getThemePreference } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const [seo, platform] = await Promise.all([getPublicSeoSettings(), getPublicPlatformSettings()]);
  let image = "/images/branding/social-preview.png";
  if (seo.og_image.startsWith("/") && !seo.og_image.startsWith("//")) image = seo.og_image;
  else {
    try {
      const parsed = new URL(seo.og_image);
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password) image = parsed.href;
    } catch { /* Keep the known-good local social image when the setting is invalid. */ }
  }
  return {
    title: { default: seo.title, template: `%s | ${seo.title.split("|")[0].trim() || "متجرك"}` },
    description: seo.description,
    keywords: seo.keywords.split(/[،,]/).map((word) => word.trim()).filter(Boolean),
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store"),
    verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
    robots: { index: seo.indexing, follow: seo.indexing },
    openGraph: { siteName: seo.title, locale: "ar_EG", type: "website", title: seo.title, description: seo.description, images: [{ url: image, width: 1200, height: 630, alt: seo.title }] },
    twitter: { card: "summary_large_image", title: seo.title, description: seo.description, images: [image] },
    manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: platform.icon_url.startsWith("/") || platform.icon_url.startsWith("https://") ? platform.icon_url : "/icons/icon-32x32.png" }, { url: "/icons/icon-32x32.png", sizes: "32x32", type: "image/png" }], apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
  };
}

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = DEFAULT_LOCALE;
  const theme = await getThemePreference();
  const platform = await getPublicPlatformSettings();
  const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store";
  const structuredData = siteUrl ? { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${siteUrl}/#organization`, name: platform.app_name, description: platform.description, url: siteUrl, logo: `${siteUrl}${platform.logo_url.startsWith("/") ? platform.logo_url : "/brand/logo-full.png"}` },
    { "@type": "WebSite", "@id": `${siteUrl}/#website`, name: platform.app_name, description: platform.description, url: siteUrl, inLanguage: "ar-EG", potentialAction: { "@type": "SearchAction", target: `${siteUrl}/search?q={search_term_string}`, "query-input": "required name=search_term_string" } },
  ] } : null;
  return <html lang={locale} dir={directionFor(locale)} data-theme={theme} data-scroll-behavior="smooth"><body>{structuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} /> : null}<StorefrontShell theme={theme}>{children}</StorefrontShell></body></html>;
}
