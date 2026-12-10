import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "text/plain": "txt" };

export async function POST(request: Request) {
  const contentLength=Number(request.headers.get("content-length")||0);
  if(contentLength>MAX_FILE_SIZE+32_768) return NextResponse.json({error:"file_size_limit"},{status:413});
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "invalid_form" }, { status: 400 }); }
  const ticketId = String(form.get("ticket_id") || "");
  const body = String(form.get("message") || "").trim();
  const file = form.get("file");
  const internal = form.get("internal") === "true";
  if (!/^[0-9a-f-]{36}$/i.test(ticketId) || body.length < 1 || body.length > 5000 || (file && !(file instanceof File))) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  if (internal && (await db.rpc("has_staff_permission", { p_permission: "support.manage" })).data !== true) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!(file instanceof File)) {
    const { error } = internal
      ? await db.rpc("reply_support_ticket_with_attachment", { p_ticket_id: ticketId, p_body: body, p_attachment_path: null, p_internal: true })
      : await db.rpc("reply_support_ticket", { p_ticket_id: ticketId, p_body: body });
    if (error) return NextResponse.json({ error: "message_save_failed" }, { status: 400 });
    return NextResponse.json({ ok: true }, { status: 201 });
  }
  if (!file.size || file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "file_size_limit" }, { status: 413 });
  const { data: ticket } = await db.from("support_tickets").select("id").eq("id", ticketId).not("status", "in", "(resolved,closed)").maybeSingle();
  if (!ticket) return NextResponse.json({ error: "ticket_not_found" }, { status: 404 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(bytes);
  let mime = detected?.mime;
  let extension = detected?.ext;
  if (!detected) {
    const text = new TextDecoder("utf-8", { fatal: true });
    try {
      const value = text.decode(bytes);
      if (value.includes("\u0000") || /[\u0001-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error("not_plain_text");
      mime = "text/plain"; extension = "txt";
    } catch { return NextResponse.json({ error: "unsupported_file_type" }, { status: 415 }); }
  }
  if (!mime || !extension || !EXTENSIONS[mime] || EXTENSIONS[mime] !== extension) return NextResponse.json({ error: "unsupported_file_type" }, { status: 415 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "storage_not_configured" }, { status: 503 });
  const path = `${ticketId}/${user.id}/${randomUUID()}.${extension}`;
  const { error: uploadError } = await admin.storage.from("support-attachments").upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) return NextResponse.json({ error: "upload_failed" }, { status: 500 });
  const { error: messageError } = await db.rpc("reply_support_ticket_with_attachment", { p_ticket_id: ticketId, p_body: body, p_attachment_path: path, p_internal: internal });
  if (messageError) {
    await admin.storage.from("support-attachments").remove([path]);
    return NextResponse.json({ error: "message_save_failed" }, { status: 400 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
