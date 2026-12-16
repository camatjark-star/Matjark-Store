import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { normalizeAdminProductCsvHeaders } from "@/lib/admin-product-import";
import { extractProductRowsFromExcel, extractProductRowsFromLegacyExcel, extractProductRowsFromPdf, normalizeImportDigits, normalizeImportNumber, type ParsedProductRow } from "@/lib/product-pdf-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 10_000;

function foreignOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin !== new URL(request.url).origin; } catch { return true; }
}

function parseCsv(text: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += char;
  }
  if (quoted) return null;
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

function csvRows(text: string, vendorId: string): ParsedProductRow[] {
  const records = parseCsv(text.replace(/^\uFEFF/, ""));
  if (!records?.length) throw new Error("csv_format");
  const headers = normalizeAdminProductCsvHeaders(records[0]);
  const required = ["name", "price"];
  const supported = new Set(["vendor_id", "category_id", "category", "name", "description", "price", "discount_price", "stock_quantity", "barcode", "sku", "cost", "brand", "unit", "tax_rate", "preparation_minutes", "specifications_json", "images_json", "is_available", "is_featured"]);
  if (new Set(headers).size !== headers.length || required.some((name) => !headers.includes(name)) || headers.some((name) => !supported.has(name))) throw new Error("csv_headers");
  if (headers.includes("vendor_id")) {
    const vendorIndex = headers.indexOf("vendor_id");
    if (records.slice(1).some((row) => row[vendorIndex]?.trim() && row[vendorIndex].trim() !== vendorId)) throw new Error("csv_store");
  }
  const read = (cells: string[], key: string) => cells[headers.indexOf(key)]?.trim() ?? "";
  const data = records.slice(1).filter((cells) => cells.some((cell) => cell.trim()));
  if (!data.length || data.some((cells) => cells.length !== headers.length)) throw new Error("csv_rows");
  return data.map((cells, index) => {
    const price = normalizeImportNumber(read(cells, "price"));
    const quantity = normalizeImportDigits(read(cells, "stock_quantity")).replace(/[^0-9]/g, "");
    const row = {
      name: read(cells, "name"), price, stock_quantity: quantity,
      barcode: read(cells, "barcode"), sku: read(cells, "sku"),
      description: read(cells, "description"), category: read(cells, "category") || read(cells, "category_id"),
      cost: normalizeImportNumber(read(cells, "cost")), brand: read(cells, "brand"), unit: read(cells, "unit"), row_number: index + 1,
      warnings: [] as string[],
      discount_price: normalizeImportNumber(read(cells, "discount_price")), tax_rate: normalizeImportNumber(read(cells, "tax_rate")),
      preparation_minutes: normalizeImportDigits(read(cells, "preparation_minutes")).replace(/[^0-9]/g, ""),
      specifications_json: read(cells, "specifications_json"),
      images_json: read(cells, "images_json"), is_available: read(cells, "is_available").toLowerCase(), is_featured: read(cells, "is_featured").toLowerCase(),
    };
    if (!row.name) row.warnings.push("missing name");
    if (!price || !Number.isFinite(Number(price))) row.warnings.push("invalid price");
    if (quantity && !/^\d+$/.test(quantity)) row.warnings.push("invalid quantity");
    return row;
  });
}

export async function POST(request: NextRequest) {
  if (foreignOrigin(request)) return NextResponse.json({ error: "invalid_origin" }, { status: 403 });
  const { db } = await requireAdminPermission("catalog.manage", "/admin/products/import-export");
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "invalid_file" }, { status: 400 }); }
  const vendorId = String(form.get("vendor_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(vendorId)) return NextResponse.json({ error: "choose_store" }, { status: 400 });
  const { data: vendor } = await db.from("vendors").select("id,business_name,status").eq("id", vendorId).eq("status", "approved").maybeSingle();
  if (!vendor) return NextResponse.json({ error: "store_unavailable" }, { status: 403 });
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "choose_file" }, { status: 400 });
  const extension = file.name.toLowerCase().split(".").pop() || "";
  if (!["pdf", "xlsx", "xlsm", "xls", "csv"].includes(extension)) return NextResponse.json({ error: "unsupported_file" }, { status: 415 });
  if (file.size < 10 || file.size > MAX_BYTES) return NextResponse.json({ error: "file_size" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = extension === "pdf";
  const excel = extension === "xlsx" || extension === "xlsm";
  const legacyExcel = extension === "xls";
  if ((pdf && new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") || (excel && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) || (legacyExcel && !(bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0))) return NextResponse.json({ error: "file_signature" }, { status: 415 });

  let result: { rows: ParsedProductRow[]; pageCount: number };
  try {
    if (pdf) result = await extractProductRowsFromPdf(bytes);
    else if (excel) result = await extractProductRowsFromExcel(bytes);
    else if (legacyExcel) result = extractProductRowsFromLegacyExcel(bytes);
    else {
      const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (content.includes("\0")) return NextResponse.json({ error: "csv_format" }, { status: 415 });
      result = { rows: csvRows(content, vendorId), pageCount: 1 };
    }
  } catch (cause) {
    const code = cause instanceof Error ? cause.message : "";
    if (code.startsWith("csv_")) return NextResponse.json({ error: code }, { status: 422 });
    if (code === "pdf_ocr_page_limit") return NextResponse.json({ error: code }, { status: 413 });
    if (code === "pdf_ocr_failed") return NextResponse.json({ error: code }, { status: 422 });
    console.error("Admin product import preview failed", { code });
    return NextResponse.json({ error: pdf ? "pdf_unreadable" : "file_unreadable" }, { status: 422 });
  }
  if (result.rows.length > MAX_ROWS) return NextResponse.json({ error: "too_many_rows" }, { status: 413 });
  if (!result.rows.length) return NextResponse.json({ error: pdf ? "pdf_no_table" : "no_rows" }, { status: 422 });

  const barcodes = [...new Set(result.rows.map((row) => row.barcode).filter(Boolean))];
  const skus = [...new Set(result.rows.map((row) => row.sku).filter(Boolean))];
  const existing = new Set<string>();
  for (let offset = 0; offset < Math.max(barcodes.length, skus.length); offset += 100) {
    const [barcodeResult, skuResult] = await Promise.all([
      barcodes.length ? db.from("products").select("barcode").eq("vendor_id", vendorId).in("barcode", barcodes.slice(offset, offset + 100)) : Promise.resolve({ data: [], error: null }),
      skus.length ? db.from("products").select("sku").eq("vendor_id", vendorId).in("sku", skus.slice(offset, offset + 100)) : Promise.resolve({ data: [], error: null }),
    ]);
    if (barcodeResult.error || skuResult.error) return NextResponse.json({ error: "duplicate_check_failed" }, { status: 503 });
    barcodeResult.data?.forEach((row) => { if (row.barcode) existing.add(`b:${row.barcode}`); });
    skuResult.data?.forEach((row) => { if (row.sku) existing.add(`s:${row.sku}`); });
  }
  const inFile = new Set<string>();
  const rows = result.rows.map((row) => {
    const codes = [row.barcode ? `b:${row.barcode}` : "", row.sku ? `s:${row.sku}` : ""].filter(Boolean);
    const duplicate = codes.some((code) => inFile.has(code));
    const alreadyExists = codes.some((code) => existing.has(code));
    codes.forEach((code) => inFile.add(code));
    return { ...row, duplicate, existing: alreadyExists };
  });
  const { data: internalCategories } = await db.from("vendor_product_categories").select("id,name").eq("vendor_id", vendorId).eq("is_active", true);
  const normalizeCategory=(value:string)=>value.normalize("NFKC").replace(/[ًٌٍَُِْـ]/g,"").replace(/[\s_-]+/g," ").replace(/[^\p{L}\p{N} ]/gu,"").trim().toLocaleLowerCase();
  const categoryLabel=(value:unknown)=>{if(value&&typeof value==="object"){const localized=value as Record<string,unknown>;return String(localized.ar??localized.en??"");}return String(value??"");};
  const categoryNames=[...new Set(rows.map((row)=>row.category.trim()).filter(Boolean))];
  const categorySummary=categoryNames.map((name)=>{
    const key=normalizeCategory(name);
    const match=(internalCategories??[]).find((category)=>normalizeCategory(categoryLabel(category.name))===key);
    return {name,matchedCategoryId:match?.id??"",productCount:rows.filter((row)=>normalizeCategory(row.category)===key).length};
  });
  const availableCategories=(internalCategories??[]).map((category)=>({id:String(category.id),name:categoryLabel(category.name)}));
  return NextResponse.json({ fileName: file.name.slice(0, 180), fileType: extension, storeName: vendor.business_name, pageCount: result.pageCount, categorySummary, availableCategories, rows }, { headers: { "Cache-Control": "no-store" } });
}
