import { requireAdminPermission } from "@/lib/auth";
import type { ProductInventoryRow } from "@/lib/inventory";

export const dynamic = "force-dynamic";

function cell(value: unknown) {
  let text = typeof value === "string" ? value : value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET() {
  const { db } = await requireAdminPermission("catalog.manage");
  const columns = ["vendor_id", "category_id", "name", "description", "price", "discount_price", "stock_quantity", "sku", "barcode", "cost", "brand", "unit", "tax_rate", "preparation_minutes", "is_available", "is_featured"];
  const labels = ["\u0645\u0639\u0631\u0641 \u0627\u0644\u0645\u062a\u062c\u0631", "\u0645\u0639\u0631\u0641 \u0627\u0644\u0642\u0633\u0645", "\u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u062a\u062c", "\u0627\u0644\u0648\u0635\u0641", "\u0627\u0644\u0633\u0639\u0631", "\u0633\u0639\u0631 \u0627\u0644\u062e\u0635\u0645", "\u0627\u0644\u0643\u0645\u064a\u0629", "\u0631\u0645\u0632 SKU", "\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f", "\u0627\u0644\u062a\u0643\u0644\u0641\u0629", "\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062a\u062c\u0627\u0631\u064a\u0629", "\u0627\u0644\u0648\u062d\u062f\u0629", "\u0646\u0633\u0628\u0629 \u0627\u0644\u0636\u0631\u064a\u0628\u0629", "\u0645\u062f\u0629 \u0627\u0644\u062a\u062d\u0636\u064a\u0631 \u0628\u0627\u0644\u062f\u0642\u0627\u0626\u0642", "\u0645\u062a\u0627\u062d", "\u0645\u0645\u064a\u0632"];
  const select = "id,vendor_id,category_id,name,description,price,discount_price,sku,barcode,cost,brand,unit,tax_rate,preparation_minutes,specifications,is_available,is_featured";
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("products").select(select).order("id", { ascending: true }).range(offset, offset + 999);
    if (error) return new Response("تعذر تجهيز ملف المنتجات.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    rows.push(...(data ?? []) as unknown as Record<string, unknown>[]);
    if ((data?.length ?? 0) < 1000) break;
  }
  const { data: inventory, error: inventoryError } = rows.length ? await db.rpc("get_authorized_product_inventory", {
    p_vendor_id: null,
    p_product_ids: rows.map((row) => String(row.id)),
    p_stock_filter: null,
  }) : { data: [], error: null };
  if (inventoryError) return new Response("تعذر تجهيز بيانات المخزون.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const inventoryById = new Map<string, number>(((inventory ?? []) as ProductInventoryRow[]).map((row) => [row.product_id, row.stock_quantity]));
  const rowsWithStock: Record<string, unknown>[] = rows.map((row) => ({ ...row, stock_quantity: inventoryById.get(String(row.id)) ?? 0 }));
  const csv = `\uFEFF${labels.join(",")}\r\n${rowsWithStock.map((row) => columns.map((key) => cell(key === "name" || key === "description" ? (row[key] as Record<string, unknown> | null)?.ar ?? (row[key] as Record<string, unknown> | null)?.en : key === "cost" || key === "brand" || key === "unit" ? (row.specifications as Record<string, unknown> | null)?.[key] : row[key])).join(",")).join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="matjark-products-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
