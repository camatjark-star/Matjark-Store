import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { getDefaultProductPrice, parseProductPriceOptions } from "@/lib/product-price-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function foreignOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin !== new URL(request.url).origin; } catch { return true; }
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: NextRequest) {
  if (foreignOrigin(request)) return NextResponse.json({ error: "invalid_origin" }, { status: 403 });
  const { db } = await requireAdminPermission("catalog.manage", "/admin/products/import-export");
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  const value = body as Record<string, unknown>;
  const vendorId = typeof value.vendorId === "string" ? value.vendorId : "";
  const mode = value.mode;
  const sourceName = typeof value.fileName === "string" ? value.fileName.slice(0, 180) : "";
  if (!validUuid(vendorId) || !/\.(pdf|xlsx|xlsm|xls|csv)$/i.test(sourceName) || !Array.isArray(value.rows) || value.rows.length < 1 || value.rows.length > 1000 || !["skip", "update"].includes(String(mode))) {
    return NextResponse.json({ error: "invalid_batch" }, { status: 400 });
  }
  const { data: vendor } = await db.from("vendors").select("id,status").eq("id", vendorId).eq("status", "approved").maybeSingle();
  if (!vendor) return NextResponse.json({ error: "store_unavailable" }, { status: 403 });

  const rows = value.rows.map((raw) => {
    if (!raw || typeof raw !== "object") return null;
    const row = raw as Record<string, unknown>;
    const text = (key: string, max: number) => typeof row[key] === "string" ? String(row[key]).trim().slice(0, max) : "";
    return {
      name: text("name", 160),
      description: text("description", 4000),
      price: text("price", 20),
      stock_quantity: text("stock_quantity", 10),
      category_id: text("category_id", 36),
      vendor_category_id: text("vendor_category_id", 36),
      category_name: text("category_name", 160),
      barcode: text("barcode", 80),
      sku: text("sku", 80),
      brand: text("brand", 120),
      unit: text("unit", 80),
      cost: text("cost", 20),
      specifications_json: text("specifications_json", 10000),
      price_options: Array.isArray(row.price_options) ? parseProductPriceOptions(row.price_options)?.map(({ name, price, is_available, is_default, sort_order }) => ({ name, price, is_available, is_default, sort_order })) : null,
      stock_quantity_missing: row.stock_quantity_missing === true,
      is_available: text("is_available", 10).toLowerCase(),
      is_featured: text("is_featured", 10).toLowerCase(),
    };
  });
  if (rows.some((row) => !row || !row.name || !/^\d{1,10}(\.\d{1,2})?$/.test(row.price) || Number(row.price) <= 0 || !row.category_name || !row.price_options || Boolean(row.price_options.length && Number(getDefaultProductPrice(row.price_options)) !== Number(row.price)) || (row.category_id !== "" && !validUuid(row.category_id)) || (row.vendor_category_id !== "" && !validUuid(row.vendor_category_id)))) {
    return NextResponse.json({ error: "invalid_product_rows" }, { status: 422 });
  }
  const batchLabel = Number.isInteger(value.batchNumber) && Number.isInteger(value.batchCount) ? ` (${value.batchNumber}/${value.batchCount})` : "";
  const idempotencyKey = createHash("sha256").update(JSON.stringify({ vendorId, fileName: sourceName, batchNumber: value.batchNumber, batchCount: value.batchCount, mode, rows })).digest("hex");
  const { data, error } = await db.rpc("import_product_catalog", {
    p_vendor_id: vendorId,
    p_rows: rows,
    p_mode: mode,
    p_source_name: `${sourceName}${batchLabel}`,
    p_idempotency_key: idempotencyKey,
  });
  if (error) {
    console.error("Admin product import RPC failed", { code: error.code, message: error.message });
    return NextResponse.json({
      error: "insert_failed",
      detail: error.message,
      code: error.code,
    }, { status: 422 });
  }
  const result = Array.isArray(data) ? data[0] : data;
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/import-export");
  revalidatePath("/merchant/products");
  revalidatePath("/products");
  return NextResponse.json({
    ok: true,
    imported_count: Number(result?.imported_count ?? 0),
    updated_count: Number(result?.updated_count ?? 0),
    skipped_count: Number(result?.skipped_count ?? 0),
    category_count: Number(result?.category_count ?? 0),
  }, { headers: { "Cache-Control": "no-store" } });
}
