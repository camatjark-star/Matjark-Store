import ExcelJS from "exceljs";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import bidiFactory from "bidi-js";

export type FinanceExportEntry = {
  effective_at: string;
  order_number: string | null;
  reference: string | null;
  entry_type: string;
  display_type: string;
  payment_method: string | null;
  collection_party: string | null;
  refund_party: string | null;
  order_value_base?: number;
  amount_base: number;
  commission_base: number;
  net_base: number;
  payment_status: string | null;
  settlement_status: string | null;
  notes: string | null;
};

const require = createRequire(import.meta.url);
const arabicReshaper = require("arabic-reshaper") as { convertArabic(value: string): string };
const bidi = bidiFactory();

function entryCells(row: FinanceExportEntry) {
  return [
    new Date(row.effective_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" }),
    row.order_number || row.reference || "",
    row.display_type,
    row.payment_method || "",
    row.entry_type === "payment_refund"
      ? `ردّه ${row.refund_party === "admin" ? "الإدارة" : row.refund_party === "merchant" ? "التاجر" : "غير محدد"}`
      : row.collection_party === "admin" ? "الإدارة" : row.collection_party === "merchant" ? "التاجر" : "",
    Number(row.order_value_base || 0),
    Number(row.amount_base || 0),
    Number(row.commission_base || 0),
    Number(row.net_base || 0),
    row.settlement_status || row.payment_status || "مسجل",
    row.notes || "",
  ];
}

export async function financeStatementXlsx(
  title: string,
  period: string,
  summary: { opening: number; sales: number; commission: number; closing: number },
  rows: FinanceExportEntry[],
) {
  const book = new ExcelJS.Workbook();
  book.creator = "MATJARK";
  const sheet = book.addWorksheet("كشف الحساب");
  sheet.addRow([title]);
  sheet.addRow([`الفترة: ${period}`]);
  sheet.addRow(["رصيد بداية الفترة", summary.opening, "مبيعات الفترة", summary.sales, "العمولات", summary.commission, "الرصيد النهائي", summary.closing]);
  sheet.addRow(["التاريخ", "الطلب / المرجع", "نوع الحركة", "وسيلة الدفع", "جهة التحصيل", "قيمة الطلب", "المبلغ", "العمولة", "الصافي", "الحالة", "الملاحظات"]);
  for (const row of rows) sheet.addRow(entryCells(row));
  sheet.getRow(1).font = { bold: true, size: 15 };
  sheet.getRow(4).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 4 }];
  sheet.columns = [
    { width: 23 }, { width: 22 }, { width: 28 }, { width: 20 }, { width: 16 },
    { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 18 }, { width: 42 },
  ];
  return Buffer.from(await book.xlsx.writeBuffer());
}

export async function financeStatementPdf(
  title: string,
  period: string,
  summary: { opening: number; sales: number; commission: number; closing: number },
  rows: FinanceExportEntry[],
) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setSubject(`كشف مالي للفترة ${period}`);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFile(join(process.cwd(), "public", "fonts", "Amiri-Regular.ttf")), { subset: true });
  const pageSize: [number, number] = [842, 595];
  const columns = [
    { key: 0, width: 64 }, { key: 1, width: 70 }, { key: 2, width: 85 },
    { key: 3, width: 57 }, { key: 4, width: 46 }, { key: 5, width: 61 },
    { key: 6, width: 62 }, { key: 7, width: 58 }, { key: 8, width: 58 },
    { key: 9, width: 62 }, { key: 10, width: 155 },
  ] as const;
  let page = doc.addPage(pageSize);
  let y = 560;

  const shaped = (value: string) => {
    const reshaped = arabicReshaper.convertArabic(value);
    return bidi.getReorderedString(reshaped, bidi.getEmbeddingLevels(reshaped, "rtl"));
  };
  const draw = (value: string, x: number, width: number, size: number, right = true) => {
    const text = shaped(value.replace(/[\r\n]+/g, " ").slice(0, 100));
    const renderedWidth = Math.min(font.widthOfTextAtSize(text, size), width - 6);
    page.drawText(text, {
      x: right ? x + width - renderedWidth - 3 : x + 3,
      y,
      size,
      font,
      color: rgb(0.13, 0.15, 0.17),
      maxWidth: width - 6,
    });
  };
  const header = () => {
    draw(title, 32, 778, 15);
    y -= 25;
    draw(`الفترة: ${period}`, 32, 778, 9);
    y -= 17;
    draw(`بداية: ${summary.opening.toFixed(2)} ج.م  |  المبيعات: ${summary.sales.toFixed(2)} ج.م  |  العمولات: ${summary.commission.toFixed(2)} ج.م  |  النهاية: ${summary.closing.toFixed(2)} ج.م`, 32, 778, 9);
    y -= 20;
    page.drawRectangle({ x: 32, y: y - 5, width: 778, height: 18, color: rgb(0.94, 0.96, 0.91) });
    const labels = ["التاريخ", "الطلب/المرجع", "الحركة", "الدفع", "المحصّل", "قيمة الطلب", "المبلغ", "العمولة", "الصافي", "الحالة", "ملاحظات"];
    let x = 32;
    for (const column of columns) {
      draw(labels[column.key], x, column.width, 7);
      x += column.width;
    }
    y -= 19;
  };
  header();
  for (const row of rows) {
    if (y < 34) {
      page = doc.addPage(pageSize);
      y = 560;
      header();
    }
    const values = entryCells(row).map((value) => typeof value === "number" ? value.toFixed(2) : value);
    let x = 32;
    for (const column of columns) {
      draw(String(values[column.key] ?? ""), x, column.width, 6.5);
      x += column.width;
    }
    page.drawLine({ start: { x: 32, y: y - 5 }, end: { x: 810, y: y - 5 }, thickness: 0.3, color: rgb(0.86, 0.87, 0.85) });
    y -= 15;
  }
  return Buffer.from(await doc.save());
}
