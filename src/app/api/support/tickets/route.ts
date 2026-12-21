import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES = new Set(["orders", "products", "payments", "settlements", "shipping", "account", "other"]);

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 32_768) {
    return NextResponse.json({ error: "invalid_input" }, { status: 413 });
  }

  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const subject = String(form.get("subject") || "").trim();
  const body = String(form.get("message") || "").trim();
  const category = String(form.get("category") || "other");
  const orderId = String(form.get("order_id") || "").trim() || null;
  const idempotencyKey = String(form.get("idempotency_key") || "").trim().toLowerCase();
  if (!UUID_PATTERN.test(idempotencyKey) || subject.length < 3 || subject.length > 160
    || body.length < 1 || body.length > 5000 || !CATEGORIES.has(category)
    || (orderId && !UUID_PATTERN.test(orderId))) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const { data: profile, error: profileError } = await db.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (profileError || !profile?.is_active) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const requesterRole = profile.role === "vendor" ? "vendor" : profile.role === "customer" ? "customer" : null;
  if (!requesterRole) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let vendorId: string | null = null;
  if (requesterRole === "vendor") {
    const { data: vendor, error } = await db.from("vendors").select("id").eq("owner_id", user.id).maybeSingle();
    if (error || !vendor) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    vendorId = vendor.id;
  }

  const { data: ticketId, error } = await db.rpc("create_support_ticket", {
    p_requester_role: requesterRole,
    p_vendor_id: vendorId,
    p_order_id: orderId,
    p_subject: subject,
    p_category: category,
    p_body: body,
    p_idempotency_key: idempotencyKey,
  });
  if (error) {
    console.error("Support ticket creation failed", { code: error.code ?? null, message: error.message });
    const conflict = error.code === "22023" && /key was reused/i.test(error.message ?? "");
    return NextResponse.json({ error: conflict ? "idempotency_conflict" : "ticket_save_failed" }, { status: conflict ? 409 : error.code ? 400 : 503 });
  }

  revalidatePath("/account/support");
  revalidatePath("/admin/support");
  return NextResponse.json({ ok: true, ticketId }, { status: 201 });
}
