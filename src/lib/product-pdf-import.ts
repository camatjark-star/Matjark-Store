import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export type ParsedProductRow = {
  name: string; price: string; stock_quantity: string; barcode: string; sku: string;
  description: string; category: string; cost: string; brand: string; unit: string; row_number: number; warnings: string[];
};

export function normalizeImportDigits(value: string) {
  return value.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٬]/g, ',').replace(/[٫]/g, '.').trim();
}
export function normalizeImportNumber(value:string){
  let clean=normalizeImportDigits(value).replace(/[^0-9,.-]/g,'');
  const comma=clean.lastIndexOf(','),dot=clean.lastIndexOf('.');
  if(comma>=0&&dot>=0){clean=comma>dot?clean.replace(/\./g,'').replace(',','.'):clean.replace(/,/g,'');}
  else if(comma>=0){const tail=clean.length-comma-1;clean=tail===3?clean.replace(/,/g,''):clean.replace(/,/g,'.');}
  return clean;
}

const fieldAliases: Record<keyof Omit<ParsedProductRow, 'row_number' | 'warnings'>, string[]> = {
  name: ['name','product','item','اسم','اسم المنتج','المنتج','الصنف','البيان'],
  price: ['price','sale price','selling price','السعر','سعر البيع','سعر'],
  stock_quantity: ['stock','quantity','qty','inventory','المخزون','الكمية','كمية'],
  barcode: ['barcode','bar code','ean','upc','باركود','الباركود'],
  sku: ['sku','code','product code','item code','كود','رمز المنتج','كود المنتج'],
  description: ['description','details','الوصف','تفاصيل'],
  category: ['category','department','التصنيف','القسم','الفئة'],
  cost: ['cost','purchase price','buy price','التكلفة','سعر الشراء'],
  brand: ['brand','manufacturer','العلامة التجارية','الماركة'],
  unit: ['unit','uom','الوحدة'],
};
function canonical(value: string) { return value.toLocaleLowerCase().replace(/[\s_()-]+/g, '').replace(/[ًٌٍَُِّْـ]/g, ''); }
function fieldFor(value: string) {
  const key = canonical(value);
  return (Object.entries(fieldAliases).find(([, aliases]) => aliases.some((alias) => canonical(alias) === key))?.[0] ?? null) as keyof typeof fieldAliases | null;
}

export function parseProductTable(text: string): ParsedProductRow[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\u00a0/g, ' ').trim()).filter(Boolean);
  let headers: { field: keyof typeof fieldAliases; index: number }[] = [];
  let output: ParsedProductRow[] = [];
  let rowNumber = 0;
  for (const line of lines) {
    const cells = line.includes('\t') ? line.split('\t').map((cell) => cell.trim()) : line.split(/\s{2,}|\s+\|\s+/).map((cell) => cell.trim());
    const recognized = cells.map((cell, index) => ({ field: fieldFor(cell), index })).filter((entry): entry is { field: keyof typeof fieldAliases; index: number } => entry.field !== null);
    if (recognized.some((entry) => entry.field === 'name') && recognized.some((entry) => entry.field === 'price')) {
      headers = recognized; continue;
    }
    if (headers.length < 2) continue;
    const cellsForRow = line.includes('\t') ? cells : line.split(/\s{2,}|\s+\|\s+/).map((cell) => cell.trim());
    if (cellsForRow.length < headers.length) continue;
    const row = Object.fromEntries(headers.map(({ field, index }) => [field, cellsForRow[index] ?? ''])) as Record<keyof typeof fieldAliases, string>;
    rowNumber++;
    const name = row.name?.trim() ?? '';
    const price = normalizeImportNumber(row.price ?? '');
    const stock = normalizeImportDigits(row.stock_quantity ?? '').replace(/[^0-9.-]/g, '');
    const warnings:string[]=[];
    if(!name)warnings.push('اسم المنتج مفقود');
    if(name.length>160)warnings.push('اسم المنتج يتجاوز الحد المسموح');
    if(!price||!Number.isFinite(Number(price)))warnings.push('السعر مفقود أو غير واضح');
    if(stock===''||!/^\d+$/.test(stock))warnings.push('الكمية مفقودة أو غير صحيحة');
    output.push({ name, price, stock_quantity: stock, barcode: row.barcode?.trim() ?? '', sku: row.sku?.trim() ?? '', description: row.description?.trim() ?? '', category: row.category?.trim() ?? '', cost: row.cost?.trim() ?? '', brand: row.brand?.trim() ?? '', unit: row.unit?.trim() ?? '', row_number: rowNumber, warnings });
  }
  return output;
}

export async function extractProductRowsFromPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, useSystemFonts: true });
  const pdf = await task.promise;
  const pageTexts: string[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = content.items.filter((item) => 'str' in item) as { str: string; transform: number[] }[];
      const grouped = new Map<number, { x: number; text: string }[]>();
      for (const item of items) {
        const y = Math.round(item.transform[5] / 3) * 3;
        const group = grouped.get(y) ?? [];
        group.push({ x: item.transform[4], text: item.str }); grouped.set(y, group);
      }
      pageTexts.push([...grouped.entries()].sort(([a], [b]) => b - a).map(([, row]) => row.sort((a, b) => a.x - b.x).map((item) => item.text).join('  ')).join('\n'));
      page.cleanup();
    }
    return { rows: parseProductTable(pageTexts.join('\n')), pageCount: pdf.numPages, textLength: pageTexts.join('').length };
  } finally { await task.destroy(); }
}
