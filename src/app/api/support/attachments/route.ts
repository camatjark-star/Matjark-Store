import { fileTypeFromBuffer } from "file-type";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "text/plain": "txt",
};
const SUPPORT_STATUSES = new Set(["new", "open", "in_progress", "waiting_customer", "resolved", "closed"]);
const SUPPORT_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);

function rpcError(error: { code?: string; message?: string }) {
  const conflict = error.code === "22023" && /key was reused/i.test(error.message ?? "");
  return NextResponse.json(
    { error: conflict ? "idempotency_conflict" : "message_save_failed" },
    { status: conflict ? 409 : error.code ? 400 : 503 },
  );
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_FILE_SIZE + 32_768) return NextResponse.json({ error: "file_size_limit" }, { status: 413 });

  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const ticketId = String(form.get("ticket_id") || "");
  const body = String(form.get("message") || "").trim();
  const idempotencyKey = String(form.get("idempotency_key") || "").trim().toLowerCase();
  const file = form.get("file");
  const internal = form.get("internal") === "true";
  const status = String(form.get("status") || "");
  const priority = String(form.get("priority") || "");
  const assigneeInput = String(form.get("assigned_to") || "");
  const adminUpdate = Boolean(status || priority || assigneeInput);
  const assignee = assigneeInput || null;

  if (!UUID_PATTERN.test(ticketId) || !UUID_PATTERN.test(idempotencyKey)
    || body.length < 1 || body.length > 5000 || (file && !(file instanceof File))) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  if (adminUpdate && (!SUPPORT_STATUSES.has(status) || !SUPPORT_PRIORITIES.has(priority) || (assignee && !UUID_PATTERN.test(assignee)))) {
    return NextResponse.json({ error: "invalid_support_update" }, { status: 400 });
  }
  if ((internal || adminUpdate) && (await db.rpc("has_staff_permission", { p_permission: "support.manage" })).data !== true) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { data: ticket } = await db.from("support_tickets").select("id").eq("id", ticketId).maybeSingle();
  if (!ticket) return NextResponse.json({ error: "ticket_not_found" }, { status: 404 });

  let path: string | null = null;
  let bytes: Buffer | null = null;
  let mime: string | null = null;
  let uploadedByThisRequest = false;
  if (file instanceof File) {
    if (!file.size || file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "file_size_limit" }, { status: 413 });
    bytes = Buffer.from(await file.arrayBuffer());
    const detected = await fileTypeFromBuffer(bytes);
    let extension = detected?.ext;
    mime = detected?.mime ?? null;
    if (!detected) {
      try {
        const value = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        if (value.includes("\u0000") || /[\u0001-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error("not_plain_text");
        mime = "text/plain";
        extension = "txt";
      } catch {
        return NextResponse.json({ error: "unsupported_file_type" }, { status: 415 });
      }
    }
    if (!mime || !extension || !EXTENSIONS[mime] || EXTENSIONS[mime] !== extension) {
      return NextResponse.json({ error: "unsupported_file_type" }, { status: 415 });
    }
    path = `${ticketId}/${user.id}/${idempotencyKey}.attachment`;
  }

  let admin: ReturnType<typeof createAdminClient> = null;
  if (path && bytes && mime) {
    admin = createAdminClient();
    if (!admin) return NextResponse.json({ error: "storage_not_configured" }, { status: 503 });

    const { error: uploadError } = await admin.storage.from("support-attachments").upload(path, bytes, { contentType: mime, upsert: false });
    if (uploadError) {
      const { data: existingFile, error: existingFileError } = await admin.storage.from("support-attachments").download(path);
      if (existingFileError || !existingFile) return NextResponse.json({ error: "upload_failed" }, { status: 503 });
      const existingBytes = Buffer.from(await existingFile.arrayBuffer());
      if (!existingBytes.equals(bytes)) return NextResponse.json({ error: "idempotency_conflict" }, { status: 409 });
    } else uploadedByThisRequest = true;
  }

  const result = adminUpdate
    ? await db.rpc("admin_support_reply", {
      p_ticket_id: ticketId,
      p_body: body,
      p_internal: internal,
      p_status: status,
      p_priority: priority,
      p_assigned_to: assignee,
      p_attachment_path: path,
      p_idempotency_key: idempotencyKey,
    })
    : await db.rpc("reply_support_ticket_with_attachment", {
      p_ticket_id: ticketId,
      p_body: body,
      p_attachment_path: path,
      p_internal: internal,
      p_idempotency_key: idempotencyKey,
    });

  if (result.error) {
    console.error("Support message save failed", { code: result.error.code ?? null, message: result.error.message });
    const definitelyRejected = /^(?:22|23|42501|P0002)/.test(result.error.code ?? "");
    if (definitelyRejected && uploadedByThisRequest && path && admin) {
      const { error: cleanupError } = await admin.storage.from("support-attachments").remove([path]);
      if (cleanupError) console.error("Rejected support attachment cleanup failed", { code: cleanupError.name ?? null });
    }
    return rpcError(result.error);
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
