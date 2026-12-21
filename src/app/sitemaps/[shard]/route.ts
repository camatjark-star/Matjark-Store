import { NextResponse } from "next/server";
import { getPublicSitemapEntries, renderUrlSet, SITEMAP_URL_LIMIT } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ shard: string }> }) {
  const { shard: rawShard } = await params;
  if (!/^\d{1,6}$/.test(rawShard)) return new NextResponse(null, { status: 404 });
  const entries = await getPublicSitemapEntries();
  const shard = Number(rawShard);
  const shardCount = Math.ceil(entries.length / SITEMAP_URL_LIMIT);
  if (entries.length <= SITEMAP_URL_LIMIT || shard >= shardCount) return new NextResponse(null, { status: 404 });
  const body = renderUrlSet(entries.slice(shard * SITEMAP_URL_LIMIT, (shard + 1) * SITEMAP_URL_LIMIT));
  return new NextResponse(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
