import { NextResponse } from "next/server";
import { getPublicSitemapEntries, renderSitemapIndex, renderUrlSet, SITEMAP_URL_LIMIT } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET() {
  const entries = await getPublicSitemapEntries();
  const body = entries.length > SITEMAP_URL_LIMIT
    ? renderSitemapIndex(Math.ceil(entries.length / SITEMAP_URL_LIMIT))
    : renderUrlSet(entries);
  return new NextResponse(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
