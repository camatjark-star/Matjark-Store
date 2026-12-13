import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rejectForeignOrigin } from "@/lib/used-market-api";

export async function POST(request: NextRequest) {
  const originError = rejectForeignOrigin(request);
  if (originError) return originError;
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "authentication" }, { status: 401 });
  let body: { listingId?: unknown; reason?: unknown; details?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid" }, { status: 400 }); }
  const listingId = typeof body.listingId === "string" ? body.listingId : "";
  const reason = typeof body.reason === "string" ? body.reason : "";
  const details = typeof body.details === "string" ? body.details.slice(0, 1500) : "";
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { data, error } = await db.rpc("report_used_listing", { p_listing_id: listingId, p_reason: reason, p_details: details || null });
  if (error || !data) return NextResponse.json({ error: "unavailable" }, { status: 400 });
  return NextResponse.json({ id: data }, { status: 201 });
}
