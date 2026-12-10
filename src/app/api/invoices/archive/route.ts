import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { archiveInvoice } from "@/lib/invoice-archive";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.INVOICE_ARCHIVE_SECRET || "";
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!secret || secret.length !== supplied.length || !timingSafeEqual(Buffer.from(secret), Buffer.from(supplied))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "service_role_not_configured" }, { status: 503 });
  const { data, error } = await admin.from("invoices").select("id").is("archived_at", null).order("created_at").limit(10);
  if (error) return NextResponse.json({ error: "archive_queue_unavailable" }, { status: 500 });
  let archived = 0;
  const failures: string[] = [];
  for (const invoice of data ?? []) {
    try { await archiveInvoice(invoice.id); archived++; }
    catch { failures.push(invoice.id); }
  }
  return NextResponse.json({ processed: data?.length ?? 0, archived, failed: failures.length, failure_ids: failures });
}
