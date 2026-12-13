import { requireAdminPermission } from "@/lib/auth";
import { pdfProducts, xlsxProducts } from "@/lib/product-export";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await requireAdminPermission("catalog.manage", "/admin/products/import-export");
  const format = new URL(request.url).searchParams.get("format") || "xlsx";
  if (!["xlsx", "pdf"].includes(format)) return Response.json({ error: "unsupported_format" }, { status: 400 });
  const rows = [{
    name: { ar: "مثال: قهوة عربية", en: "Example: Arabic coffee" },
    description: { ar: "وصف مختصر للمنتج", en: "A short product description" },
    price: 120, stock_quantity: 10, sku: "SAMPLE-001", barcode: "123456789",
    category: { ar: "اختر التصنيف بعد الرفع", en: "Choose a category after upload" },
    specifications: { brand: "مثال", unit: "عبوة", cost: 80 }, is_available: false,
  }];
  const body = format === "xlsx" ? await xlsxProducts(rows, "قالب استيراد منتجات الإدارة") : await pdfProducts(rows, "قالب استيراد منتجات الإدارة");
  return new Response(body, { headers: {
    "Content-Type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
    "Content-Disposition": `attachment; filename="matjark-admin-import-template.${format}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
