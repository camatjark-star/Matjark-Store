import assert from "node:assert/strict";
import test from "node:test";
import { renderSitemapIndex, renderUrlSet, SITEMAP_ORIGIN } from "../src/lib/sitemap-xml";

test("sitemap urlset emits canonical XML and escapes values", () => {
  const xml = renderUrlSet([{ url: `${SITEMAP_ORIGIN}/products/a&b`, lastModified: "2026-12-21T00:00:00Z" }]);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(xml, /a&amp;b/);
  assert.match(xml, /<lastmod>2026-12-21T00:00:00Z<\/lastmod>/);
});

test("sitemap index names only official-origin shard URLs", () => {
  const xml = renderSitemapIndex(2);
  assert.match(xml, /<loc>https:\/\/matjark\.store\/sitemaps\/0<\/loc>/);
  assert.match(xml, /<loc>https:\/\/matjark\.store\/sitemaps\/1<\/loc>/);
  assert.doesNotMatch(xml, /localhost|127\.0\.0\.1/);
});
