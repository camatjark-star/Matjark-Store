import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rejectForeignOrigin } from "@/lib/used-market-api";

export async function POST(request: NextRequest) {
  const originError = rejectForeignOrigin(request);
  if (originError) return originError;
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "authentication" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const payload = body as Record<string, unknown>;
  const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(listingId) || message.length > 2000) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (message.length < 5) return NextResponse.json({ error: "too_short" }, { status: 400 });
  const { data, error } = await db.rpc("create_used_listing_inquiry", { p_listing_id: listingId, p_message: message });
  if (error || !data) {
    if (error?.code === "54000") return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    if (error?.code === "P0002" || error?.code === "55000") return NextResponse.json({ error: "unavailable" }, { status: 409 });
    if (error?.code === "42501") return NextResponse.json({ error: "authentication" }, { status: 401 });
    console.error("Used listing inquiry creation failed", { code: error?.code, message: error?.message });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ id: data }, { status: 201 });
}
