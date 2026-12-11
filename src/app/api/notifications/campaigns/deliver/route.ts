import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function authorized(request: Request) {
  const expected = process.env.PUSH_DELIVERY_SECRET || "";
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  return Boolean(expected && expected.length === supplied.length && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected)));
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "service_role_not_configured" }, { status: 503 });
  try {
    const { data, error } = await admin.rpc("dispatch_notification_campaigns", { p_limit: 50 });
    if (error) return NextResponse.json({ error: "campaign_dispatch_failed" }, { status: 500 });
    return NextResponse.json({ processed: Number(data) || 0 });
  } catch {
    return NextResponse.json({ error: "campaign_dispatch_failed" }, { status: 500 });
  }
}
