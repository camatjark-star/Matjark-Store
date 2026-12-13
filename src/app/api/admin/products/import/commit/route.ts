import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminPermission } from "@/lib/auth";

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
  const { db, user } = await requireAdminPermission("catalog.manage", "/admin/products/import-export");
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  const value = body as Record<string, unknown>;
  const vendorId = typeof value.vendorId === "string" ? value.vendorId : "";
  const mode = value.mode;
  const sourceName = typeof value.fileName === "string" ? value.fileName.slice(0, 180) : "";
  if (!validUuid(vendorId) || !/\.(pdf|xlsx|xlsm|csv)$/i.test(sourceName) || !Array.isArray(value.rows) || value.rows.length < 1 || value.rows.length > 250 || !["skip", "update"].includes(String(mode))) return NextResponse.json({ error: "invalid_batch" }, { status: 400 });
  const { data: vendor } = await db.from("vendors").select("id,status").eq("id", vendorId).eq("status", "approved").maybeSingle();
  if (!vendor) return NextResponse.json({ error: "store_unavailable" }, { status: 403 });

  const rows = value.rows.map((raw) => {
    if (!raw || typeof raw !== "object") return null;
    const row = raw as Record<string, unknown>;
    const text = (key: string, max: number) => typeof row[key] === "string" ? String(row[key]).trim().slice(0, max) : "";
    return {
      name: text("name", 160), description: text("description", 4000), price: text("price", 20),
      stock_quantity: text("stock_quantity", 10), category_id: text("category_id", 36),
      barcode: text("barcode", 80), sku: text("sku", 80), brand: text("brand", 120), unit: text("unit", 80), cost: text("cost", 20),
      discount_price: text("discount_price", 20), tax_rate: text("tax_rate", 20), preparation_minutes: text("preparation_minutes", 10),
      specifications_json: text("specifications_json", 10000), images_json: text("images_json", 12000),
      is_available: text("is_available", 10).toLowerCase(), is_featured: text("is_featured", 10).toLowerCase(), row_number: Number(row.row_number) || 0,
    };
  });
  const decimal = /^\d{1,10}(\.\d{1,2})?$/;
  if (rows.some((row) => {
    if (!row || !row.name || row.name.length > 160 || !decimal.test(row.price) || Number(row.price) <= 0 || !/^\d{1,9}$/.test(row.stock_quantity)
      || !validUuid(row.category_id) || !/^[A-Za-z0-9._-]{0,80}$/.test(row.barcode) || !/^[A-Za-z0-9._-]{0,80}$/.test(row.sku)
      || row.description.length > 4000 || (row.cost !== "" && (!decimal.test(row.cost) || Number(row.cost) < 0))) return true;
    if (row.discount_price && (!decimal.test(row.discount_price) || Number(row.discount_price) < 0 || Number(row.discount_price) >= Number(row.price))) return true;
    if (row.tax_rate && (!/^\d{1,3}(\.\d{1,2})?$/.test(row.tax_rate) || Number(row.tax_rate) < 0 || Number(row.tax_rate) > 100)) return true;
    if (row.preparation_minutes && (!/^\d{1,5}$/.test(row.preparation_minutes) || Number(row.preparation_minutes) > 10080)) return true;
    if ((row.is_available && !["true", "false"].includes(row.is_available)) || (row.is_featured && !["true", "false"].includes(row.is_featured))) return true;
    return !parseSpecifications(row.specifications_json) || !parseImages(row.images_json);
  })) return NextResponse.json({ error: "invalid_product_rows" }, { status: 422 });
  const parsedRows = rows as NonNullable<(typeof rows)[number]>[];
  const categoryIds = [...new Set(parsedRows.map((row) => row.category_id))];
  const { data: activeCategories, error: categoriesError } = await db.from("categories").select("id").in("id", categoryIds).eq("is_active", true);
  if (categoriesError) return NextResponse.json({ error: "category_check_failed" }, { status: 503 });
  const activeSet = new Set((activeCategories ?? []).map((category) => category.id));
  if (categoryIds.some((id) => !activeSet.has(id))) return NextResponse.json({ error: "inactive_category" }, { status: 422 });

  const codeKeys = new Set<string>();
  for (const row of parsedRows) {
    for (const key of [row.barcode && `b:${row.barcode}`, row.sku && `s:${row.sku}`].filter(Boolean) as string[]) {
      if (codeKeys.has(key)) return NextResponse.json({ error: "duplicate_in_file" }, { status: 422 });
      codeKeys.add(key);
    }
  }
  const barcodes = [...new Set(parsedRows.map((row) => row.barcode).filter(Boolean))];
  const skus = [...new Set(parsedRows.map((row) => row.sku).filter(Boolean))];
  const [barcodeResult, skuResult] = await Promise.all([
    barcodes.length ? db.from("products").select("id,barcode,sku,discount_price,tax_rate,preparation_minutes,specifications,images,is_available,is_featured,slug").eq("vendor_id", vendorId).in("barcode", barcodes) : Promise.resolve({ data: [], error: null }),
    skus.length ? db.from("products").select("id,barcode,sku,discount_price,tax_rate,preparation_minutes,specifications,images,is_available,is_featured,slug").eq("vendor_id", vendorId).in("sku", skus) : Promise.resolve({ data: [], error: null }),
  ]);
  if (barcodeResult.error || skuResult.error) return NextResponse.json({ error: "duplicate_check_failed" }, { status: 503 });
  const existingById = new Map<string, Record<string, unknown>>();
  for (const product of [...(barcodeResult.data ?? []), ...(skuResult.data ?? [])] as unknown as Record<string, unknown>[]) existingById.set(String(product.id), product);
  const byBarcode = new Map<string, Record<string, unknown>>();
  const bySku = new Map<string, Record<string, unknown>>();
  for (const product of existingById.values()) {
    if (typeof product.barcode === "string" && product.barcode) byBarcode.set(product.barcode, product);
    if (typeof product.sku === "string" && product.sku) bySku.set(product.sku, product);
  }

  let skipped = 0;
  const updates: { row: (typeof parsedRows)[number]; product: Record<string, unknown> }[] = [];
  const inserts: Record<string, unknown>[] = [];
  for (const row of parsedRows) {
    const barcodeMatch = row.barcode ? byBarcode.get(row.barcode) : undefined;
    const skuMatch = row.sku ? bySku.get(row.sku) : undefined;
    if (barcodeMatch && skuMatch && barcodeMatch.id !== skuMatch.id) return NextResponse.json({ error: "codes_match_different_products" }, { status: 409 });
    const existing = barcodeMatch ?? skuMatch;
    if (existing && mode === "skip") { skipped++; continue; }
    if (existing) updates.push({ row, product: existing });
    else inserts.push(makeProduct(row, vendorId, null));
  }

  let updated = 0;
  for (let offset = 0; offset < updates.length; offset += 10) {
    const batch = updates.slice(offset, offset + 10);
    const results = await Promise.all(batch.map(({ row, product }) => {
      const currentSpecifications = product.specifications && typeof product.specifications === "object" && !Array.isArray(product.specifications) ? product.specifications as Record<string, unknown> : {};
      const additionalSpecifications = parseSpecifications(row.specifications_json);
      if (!additionalSpecifications) return Promise.resolve({ error: { message: "invalid_specs" }, data: null });
      return db.from("products").update(makeProduct(row, vendorId, product, { ...currentSpecifications, ...additionalSpecifications })).eq("id", String(product.id)).eq("vendor_id", vendorId).select("id").maybeSingle();
    }));
    const failed = results.find((result) => result.error || !result.data);
    if (failed) return NextResponse.json({ error: "update_failed", imported_count: 0, updated_count: updated, skipped_count: skipped }, { status: 422 });
    updated += results.length;
  }

  let imported = 0;
  if (inserts.length) {
    const { data, error } = await db.from("products").insert(inserts).select("id");
    if (error || !data) return NextResponse.json({ error: error?.code === "23505" ? "duplicate_conflict" : "insert_failed", imported_count: 0, updated_count: updated, skipped_count: skipped }, { status: 422 });
    imported = data.length;
  }
  await db.from("audit_logs").insert({ actor_id: user.id, action: "admin_products_imported", entity_type: "product", metadata: { vendor_id: vendorId, source: sourceName, imported, updated, skipped } });
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/import-export");
  revalidatePath("/products");
  return NextResponse.json({ ok: true, imported_count: imported, updated_count: updated, skipped_count: skipped }, { headers: { "Cache-Control": "no-store" } });
}

function parseSpecifications(value: string): Record<string, unknown> | null {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.keys(parsed).length > 50) return null;
    if (Object.entries(parsed).some(([key, item]) => !key.trim() || key.length > 80 || (typeof item !== "string" && typeof item !== "number") || String(item).length > 2000)) return null;
    return parsed as Record<string, unknown>;
  } catch { return null; }
}

function parseImages(value: string): string[] | null {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    if (!Array.isArray(parsed) || parsed.length > 5 || !projectUrl) return null;
    const projectOrigin = new URL(projectUrl).origin;
    if (parsed.some((image) => typeof image !== "string" || image.length > 2000 || new URL(image).origin !== projectOrigin)) return null;
    return parsed as string[];
  } catch { return null; }
}

function makeProduct(row: { name: string; description: string; price: string; stock_quantity: string; category_id: string; barcode: string; sku: string; brand: string; unit: string; cost: string; discount_price: string; tax_rate: string; preparation_minutes: string; specifications_json: string; images_json: string; is_available: string; is_featured: string }, vendorId: string, existing: Record<string, unknown> | null, mergedSpecifications?: Record<string, unknown>) {
  const specs = mergedSpecifications ?? parseSpecifications(row.specifications_json) ?? {};
  if (row.brand) specs.brand = row.brand;
  if (row.unit) specs.unit = row.unit;
  if (row.cost) specs.cost = row.cost;
  const discount = row.discount_price ? Number(row.discount_price) : (existing?.discount_price as number | null | undefined) ?? null;
  const taxRate = row.tax_rate ? Number(row.tax_rate) : Number(existing?.tax_rate ?? 0);
  const preparationMinutes = row.preparation_minutes ? Number(row.preparation_minutes) : Number(existing?.preparation_minutes ?? 0);
  const images = row.images_json ? parseImages(row.images_json) ?? [] : existing?.images ?? [];
  const slugBase = row.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 55) || "product";
  return {
    vendor_id: vendorId, category_id: row.category_id,
    name: { ar: row.name, en: row.name }, description: { ar: row.description, en: row.description },
    price: Number(row.price), discount_price: discount, stock_quantity: Number(row.stock_quantity),
    sku: row.sku || null, barcode: row.barcode || null,
    tax_rate: taxRate, preparation_minutes: preparationMinutes,
    specifications: specs,
    images, is_available: row.is_available ? row.is_available === "true" : existing?.is_available ?? false,
    is_featured: row.is_featured ? row.is_featured === "true" : existing?.is_featured ?? false,
    ...(existing ? {} : { slug: `${slugBase}-${crypto.randomUUID().slice(0, 8)}` }),
  };
}
