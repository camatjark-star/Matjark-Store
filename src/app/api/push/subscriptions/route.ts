import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const endpoint = new URL(request.url).searchParams.get("endpoint") || "";
  if (!endpoint || endpoint.length > 2048) return NextResponse.json({ error: "invalid_endpoint" }, { status: 400 });
  const { data, error } = await db.from("web_push_subscriptions").select("id,expiration_time")
    .eq("user_id", user.id).eq("endpoint", endpoint).maybeSingle();
  if (error) return NextResponse.json({ error: "subscription_status_failed" }, { status: 500 });
  const valid = Boolean(data && (!data.expiration_time || new Date(data.expiration_time).getTime() > Date.now()));
  if (data && !valid) await db.from("web_push_subscriptions").delete().eq("id", data.id).eq("user_id", user.id);
  return NextResponse.json({ registered: valid });
}

export async function POST(request: Request) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }
  if (!payload || typeof payload !== "object") return NextResponse.json({ error: "invalid_subscription" }, { status: 400 });
  const value = payload as { endpoint?: unknown; expirationTime?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = typeof value.endpoint === "string" ? value.endpoint : "";
  const p256dh = typeof value.keys?.p256dh === "string" ? value.keys.p256dh : "";
  const auth = typeof value.keys?.auth === "string" ? value.keys.auth : "";
  try {
    const parsed = new URL(endpoint);
    if (!(parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname)))) throw new Error();
  } catch { return NextResponse.json({ error: "invalid_endpoint" }, { status: 400 }); }
  if (endpoint.length > 2048 || p256dh.length < 16 || p256dh.length > 256 || auth.length < 8 || auth.length > 256) {
    return NextResponse.json({ error: "invalid_subscription" }, { status: 400 });
  }
  const expiration = typeof value.expirationTime === "number" && Number.isFinite(value.expirationTime) ? new Date(value.expirationTime).toISOString() : null;
  const { error } = await db.from("web_push_subscriptions").upsert({ user_id: user.id, endpoint, p256dh, auth, expiration_time: expiration, updated_at: new Date().toISOString() }, { onConflict: "endpoint" });
  if (error) return NextResponse.json({ error: "subscription_save_failed" }, { status: 500 });
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let payload: { endpoint?: unknown };
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }
  if (typeof payload.endpoint !== "string" || payload.endpoint.length > 2048) return NextResponse.json({ error: "invalid_endpoint" }, { status: 400 });
  const { error } = await db.from("web_push_subscriptions").delete().eq("endpoint", payload.endpoint).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "subscription_delete_failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
