export const SITEMAP_URL_LIMIT = 50_000;
import { SITE_ORIGIN } from "@/lib/site";
export const SITEMAP_ORIGIN = SITE_ORIGIN;

export type SitemapEntry = { url: string; lastModified?: string };

function xmlEscape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function renderUrlSet(entries: SitemapEntry[]) {
  const rows = entries.map((entry) => `<url><loc>${xmlEscape(entry.url)}</loc>${entry.lastModified ? `<lastmod>${xmlEscape(entry.lastModified)}</lastmod>` : ""}</url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows}</urlset>`;
}

export function renderSitemapIndex(shardCount: number, origin = SITEMAP_ORIGIN) {
  const rows = Array.from({ length: shardCount }, (_, index) => `<sitemap><loc>${xmlEscape(origin)}/sitemaps/${index}</loc></sitemap>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows}</sitemapindex>`;
}
