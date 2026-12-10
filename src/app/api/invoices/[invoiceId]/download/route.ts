import { NextResponse } from "next/server";
import { archiveInvoice } from "@/lib/invoice-archive";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ invoiceId: string }> }) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { invoiceId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { data: invoice } = await db.from("invoices").select("id,pdf_storage_path").eq("id", invoiceId).maybeSingle();
  if (!invoice) return NextResponse.json({ error: "not_found" }, { status: 404 });
  let path = invoice.pdf_storage_path;
  if (!path) {
    try { path = await archiveInvoice(invoice.id); }
    catch (cause) { console.error("invoice_archive_failure", cause instanceof Error ? cause.stack : "unknown"); return NextResponse.json({ error: "archive_unavailable" }, { status: 503 }); }
  }
  const { data, error } = await db.storage.from("invoice-archives").createSignedUrl(path, 120, { download: `${invoiceId}.pdf` });
  if (error || !data?.signedUrl) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl, 302);
}
