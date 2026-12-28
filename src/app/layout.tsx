import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Suspense } from "react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { StorefrontShell, StorefrontShellFallback } from "@/components/storefront/storefront-shell";
import { getPublicPlatformSettings, SITE_ORIGIN } from "@/lib/seo";
import { DEFAULT_LOCALE, directionFor } from "@/i18n";
import { getThemePreference } from "@/lib/theme";
import { NavigationScrollManager } from "@/components/navigation-scroll-manager";
import { StorefrontSessionProvider } from "@/components/storefront/storefront-session";

const googleTagManagerId = "GTM-NBQTG8ZQ";

export async function generateMetadata(): Promise<Metadata> {
  const platform = await getPublicPlatformSettings();
  const seo = platform.seo;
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
    metadataBase: new URL(SITE_ORIGIN),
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
  const platform = { app_name: "متجرك", description: "سوق يجمعك بالمتاجر المحلية في مكان واحد.", logo_url: "/brand/logo-full.png" };
  const siteUrl = SITE_ORIGIN;
  const structuredData = siteUrl ? { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${siteUrl}/#organization`, name: platform.app_name, description: platform.description, url: siteUrl, logo: `${siteUrl}${platform.logo_url.startsWith("/") ? platform.logo_url : "/brand/logo-full.png"}` },
    { "@type": "WebSite", "@id": `${siteUrl}/#website`, name: platform.app_name, description: platform.description, url: siteUrl, inLanguage: "ar-EG", potentialAction: { "@type": "SearchAction", target: `${siteUrl}/search?q={search_term_string}`, "query-input": "required name=search_term_string" } },
  ] } : null;
  return <html lang={locale} dir={directionFor(locale)} data-theme={theme} data-scroll-behavior="auto"><body suppressHydrationWarning><NavigationScrollManager /><noscript><iframe src={`https://www.googletagmanager.com/ns.html?id=${googleTagManagerId}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="Google Tag Manager" /></noscript>{structuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} /> : null}<StorefrontSessionProvider><Suspense fallback={<StorefrontShellFallback theme={theme}>{children}</StorefrontShellFallback>}><StorefrontShell theme={theme}>{children}</StorefrontShell></Suspense></StorefrontSessionProvider><Script id="google-tag-manager" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${googleTagManagerId}');`}</Script><SpeedInsights /></body></html>;
}
