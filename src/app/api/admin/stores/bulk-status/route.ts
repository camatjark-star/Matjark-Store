import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return NextResponse.json({ error: "invalid_origin" }, { status: 403 });
  try {
    if (new URL(origin).origin !== new URL(request.url).origin) return NextResponse.json({ error: "invalid_origin" }, { status: 403 });
  } catch {
    return NextResponse.json({ error: "invalid_origin" }, { status: 403 });
  }
  const { db, user } = await requireAdminPermission("stores.manage", "/admin/stores");
  const form = await request.formData();
  const status = String(form.get("status") ?? "");
  const ids = form.getAll("vendor_ids").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!["approved", "pending", "rejected"].includes(status) || !ids.length) {
    return NextResponse.redirect(new URL("/admin/stores?error=bulk_invalid", request.url));
  }
  const { error } = await db.from("vendors").update({ status, is_open: status === "approved" }).in("id", [...new Set(ids)]);
  if (error) return NextResponse.redirect(new URL("/admin/stores?error=bulk_save", request.url));
  await db.from("audit_logs").insert(ids.map((id) => ({
    actor_id: user.id,
    action: "store_bulk_status_changed",
    entity_type: "vendor",
    entity_id: id,
    metadata: { status },
  })));
  revalidatePath("/admin/stores");
  revalidatePath("/admin");
  revalidatePath("/stores");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  return NextResponse.redirect(new URL("/admin/stores?bulk=saved", request.url));
}
