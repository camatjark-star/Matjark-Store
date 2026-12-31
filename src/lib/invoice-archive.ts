import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import arabicReshaper from "arabic-reshaper";
import bidiFactory from "bidi-js";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { createAdminClient } from "@/lib/supabase/admin";

const bidi = bidiFactory();

function shape(value: string) {
  const reshaped = arabicReshaper.convertArabic(value);
  return bidi.getReorderedString(reshaped, bidi.getEmbeddingLevels(reshaped, "rtl"));
}

function draw(page: PDFPage, font: PDFFont, text: string, x: number, y: number, size = 11, color = rgb(0.1, 0.13, 0.16)) {
  page.drawText(shape(text), { x, y, size, font, color });
}

function localized(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return String(record.ar || record.en || "منتج");
  }
  return "منتج";
}

export async function archiveInvoice(invoiceId: string) {
  const admin = createAdminClient();
  if (!admin) throw new Error("Invoice archive service is not configured");
  const { data: invoice, error: invoiceError } = await admin.from("invoices").select("id,invoice_number,order_id,total_amount,created_at,pdf_storage_path").eq("id", invoiceId).maybeSingle();
  if (invoiceError || !invoice) throw new Error("Invoice not found");
  const { data: order, error: orderError } = await admin.from("orders")
    .select("admin_deleted_at,order_number,total_amount,subtotal,tax_amount,delivery_fee,discount_amount,created_at,customer:profiles!orders_customer_id_fkey(full_name,email,phone),vendor:vendors(business_name),local_store:local_category_stores!orders_local_store_id_fkey(name),items:order_items(product_name,quantity,unit_price,discount_amount,total_amount)")
    .eq("id", invoice.order_id).single();
  if (orderError || !order || order.admin_deleted_at) throw new Error("Invoice order is unavailable");
  if (invoice.pdf_storage_path) return invoice.pdf_storage_path;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`فاتورة متجرك ${invoice.invoice_number}`);
  pdf.setSubject(`طلب ${order.order_number}`);
  pdf.setCreator("متجرك");
  pdf.registerFontkit(fontkit);
  // pdf-lib/fontkit can embed Cairo's static WOFF, while WOFF2 subsetting fails
  // on some Arabic presentation glyphs. Full WOFF embedding avoids that path.
  const fontBytes = await readFile(join(process.cwd(), "node_modules", "@fontsource", "cairo", "files", "cairo-arabic-400-normal.woff"));
  const font = await pdf.embedFont(fontBytes, { subset: false });
  const width = 595.28; const height = 841.89; const margin = 44;
  let page = pdf.addPage([width, height]);
  let y = height - margin;
  const line = () => { page.drawLine({ start: { x: margin, y: y - 8 }, end: { x: width - margin, y: y - 8 }, thickness: 0.6, color: rgb(0.82,0.85,0.88) }); y -= 22; };
  draw(page, font, "متجرك | MATJARK", margin, y, 18, rgb(0.92,0.35,0.12)); y -= 28;
  draw(page, font, "فاتورة ضريبية", margin, y, 15); y -= 22;
  draw(page, font, `رقم الفاتورة: ${invoice.invoice_number}`, margin, y); y -= 17;
  draw(page, font, `رقم الطلب: ${order.order_number}`, margin, y); y -= 17;
  draw(page, font, `التاريخ: ${new Date(invoice.created_at).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })}`, margin, y); y -= 20;
  line();
  const customer = Array.isArray(order.customer) ? order.customer[0] : order.customer;
  const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
  const localStore = Array.isArray(order.local_store) ? order.local_store[0] : order.local_store;
  const storeName = vendor?.business_name || localStore?.name?.ar || localStore?.name?.en || 'منتجات محلية';
  draw(page, font, `العميل: ${customer?.full_name || "عميل"}`, margin, y); y -= 17;
  if (customer?.email) { draw(page, font, `البريد الإلكتروني: ${customer.email}`, margin, y); y -= 17; }
  if (customer?.phone) { draw(page, font, `رقم الهاتف: ${customer.phone}`, margin, y); y -= 17; }
  draw(page, font, `المتجر: ${storeName}`, margin, y); y -= 22;
  line();
  draw(page, font, "المنتج", margin, y, 10); draw(page, font, "الكمية", 345, y, 10); draw(page, font, "سعر الوحدة", 390, y, 10); draw(page, font, "الإجمالي (جنيه)", 475, y, 10); y -= 22;
  for (const item of order.items ?? []) {
    if (y < margin + 100) { page = pdf.addPage([width, height]); y = height - margin; }
    const name = localized(item.product_name).slice(0, 40);
    draw(page, font, name, margin, y, 10);
    draw(page, font, String(item.quantity), 345, y, 10);
    draw(page, font, Number(item.unit_price).toFixed(2), 390, y, 10);
    draw(page, font, Number(item.total_amount).toFixed(2), 485, y, 10);
    y -= 20;
  }
  y -= 8; line();
  for (const [label, amount] of [["قيمة المنتجات",order.subtotal],["الضريبة",order.tax_amount],["الخصم",-Number(order.discount_amount)],["التوصيل",order.delivery_fee],["الإجمالي",order.total_amount]] as [string,number][]) {
    if (!amount && label !== "الإجمالي") continue;
    draw(page, font, label, 355, y, label === "الإجمالي" ? 13 : 11);
    draw(page, font, `${Number(amount).toFixed(2)} جنيه`, 455, y, label === "الإجمالي" ? 13 : 11, label === "الإجمالي" ? rgb(0.92,0.35,0.12) : rgb(0.1,0.13,0.16));
    y -= 21;
  }
  page.drawText(shape("تم الإنشاء بواسطة متجرك"), { x: margin, y: margin / 2, size: 8, font, color: rgb(0.45,0.49,0.52) });
  const bytes = await pdf.save();
  const path = `invoices/${invoice.id}/${invoice.id}.pdf`;
  const { error: uploadError } = await admin.storage.from("invoice-archives").upload(path, bytes, { contentType: "application/pdf", upsert: true });
  if (uploadError) throw new Error("Invoice archive upload failed");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const { error: updateError } = await admin.from("invoices").update({ pdf_storage_path: path, pdf_sha256: sha256, archived_at: new Date().toISOString() }).eq("id", invoice.id).is("archived_at", null);
  if (updateError) throw new Error("Invoice archive metadata could not be saved");
  return path;
}
