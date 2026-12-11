import { requireAdminPermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

function cell(value: unknown) {
  let text = typeof value === "string" ? value : value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET() {
  const { db } = await requireAdminPermission("catalog.manage");
  const columns = ["vendor_id", "category_id", "name", "description", "price", "discount_price", "stock_quantity", "sku", "barcode", "tax_rate", "preparation_minutes", "images_json", "specifications_json", "is_available", "is_featured"] as const;
  const labels = ["معرف المتجر", "معرف القسم", "اسم المنتج", "الوصف", "السعر", "سعر الخصم", "الكمية", "رمز SKU", "الباركود", "نسبة الضريبة", "مدة التحضير بالدقائق", "الصور (JSON)", "المواصفات (JSON)", "متاح", "مميز"];
  const select = "vendor_id,category_id,name,description,price,discount_price,stock_quantity,sku,barcode,tax_rate,preparation_minutes,images,specifications,is_available,is_featured";
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("products").select(select).order("id", { ascending: true }).range(offset, offset + 999);
    if (error) return new Response("تعذر تجهيز ملف المنتجات.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    rows.push(...(data ?? []) as unknown as Record<string, unknown>[]);
    if ((data?.length ?? 0) < 1000) break;
  }
  const csv = `\uFEFF${labels.join(",")}\r\n${rows.map((row) => columns.map((key) => cell(key === "images_json" ? row.images : key === "specifications_json" ? row.specifications : key === "name" || key === "description" ? (row[key] as Record<string, unknown> | null)?.ar ?? (row[key] as Record<string, unknown> | null)?.en : row[key])).join(",")).join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="matjark-products-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
