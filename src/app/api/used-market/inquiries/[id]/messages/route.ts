import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rejectForeignOrigin } from "@/lib/used-market-api";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const originError = rejectForeignOrigin(request);
  if (originError) return originError;
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "authentication" }, { status: 401 });
  let body: { message?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid" }, { status: 400 }); }
  const { id } = await params;
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !message) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { data, error } = await db.rpc("send_used_listing_message", { p_inquiry_id: id, p_message: message });
  if (error || !data) return NextResponse.json({ error: "unavailable" }, { status: 400 });
  return NextResponse.json({ id: data }, { status: 201 });
}
