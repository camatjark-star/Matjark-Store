import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import ExcelJS from 'exceljs';
import { createCanvas } from '@napi-rs/canvas';
import Tesseract from 'tesseract.js';
import { copyFile, mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as XLSX from 'xlsx';

const require = createRequire(import.meta.url);
GlobalWorkerOptions.workerSrc = pathToFileURL(join(process.cwd(), 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs')).href;
const canvasRuntime = require('@napi-rs/canvas') as { DOMMatrix: unknown; ImageData: unknown; Path2D: unknown };
const globalWithCanvas = globalThis as unknown as Record<string, unknown>;
globalWithCanvas.DOMMatrix ??= canvasRuntime.DOMMatrix;
globalWithCanvas.ImageData ??= canvasRuntime.ImageData;
globalWithCanvas.Path2D ??= canvasRuntime.Path2D;

const MAX_OCR_PAGES = 20;
let tessdataPathPromise: Promise<string> | null = null;
type PdfDocument = Awaited<ReturnType<typeof getDocument>["promise"]>;

function localTessdataPath() {
  if (!tessdataPathPromise) {
    tessdataPathPromise = (async () => {
      const directory = await mkdtemp(join(tmpdir(), 'matjark-tessdata-'));
      const arabicDataDirectory = (require('@tesseract.js-data/ara') as { langPath: string }).langPath;
      const englishDataDirectory = (require('@tesseract.js-data/eng') as { langPath: string }).langPath;
      const arabicData = join(dirname(arabicDataDirectory), '4.0.0_best_int', 'ara.traineddata.gz');
      const englishData = join(dirname(englishDataDirectory), '4.0.0_best_int', 'eng.traineddata.gz');
      await Promise.all([
        copyFile(arabicData, join(directory, 'ara.traineddata.gz')),
        copyFile(englishData, join(directory, 'eng.traineddata.gz')),
      ]);
      return directory;
    })();
  }
  return tessdataPathPromise;
}

export type ParsedProductRow = {
  name: string; price: string; stock_quantity: string; barcode: string; sku: string;
  description: string; category: string; cost: string; brand: string; unit: string; row_number: number; warnings: string[];
  price_options?: string[]; source_sheet?: string;
  stock_quantity_missing?: boolean;
  discount_price?: string; tax_rate?: string; preparation_minutes?: string; specifications_json?: string;
  images_json?: string; is_available?: string; is_featured?: string;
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

export function parseImportPrices(value: string): string[] {
  if (!value.trim()) return [];
  const parts = value
    .split(/[\/،,;]/)
    .map((part) => normalizeImportNumber(part))
    .filter((part) => part !== '');
  const unique = [...new Set(parts)];
  return unique.filter((part) => /^\d+(?:\.\d{1,2})?$/.test(part) && Number(part) > 0);
}

const fieldAliases: Record<keyof Omit<ParsedProductRow, 'row_number' | 'warnings' | 'price_options' | 'source_sheet' | 'stock_quantity_missing'>, string[]> = {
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
  discount_price: ['discount price','discount','سعر الخصم'],
  tax_rate: ['tax rate','tax','نسبة الضريبة'],
  preparation_minutes: ['preparation minutes','prep minutes','مدة التحضير بالدقائق'],
  specifications_json: ['specifications','specifications json','specs','المواصفات','المواصفات (json)'],
  images_json: ['images','images json','photos','الصور','الصور (json)'],
  is_available: ['is available','available','availability','متاح'],
  is_featured: ['is featured','featured','مميز'],
};
function canonical(value: string) { return (value ?? '').toLocaleLowerCase().replace(/[\s_()-]+/g, '').replace(/[ًٌٍَُِّْـ]/g, ''); }
fieldAliases.sku.push('\u0627\u0644\u0631\u0645\u0632');
function fieldFor(value: string) {
  const key = canonical(value);
  return (Object.entries(fieldAliases).find(([, aliases]) => aliases.some((alias) => canonical(alias) === key))?.[0] ?? null) as keyof typeof fieldAliases | null;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const labeledFieldsPattern = new RegExp(`(^|[\\s|,;])(${[...new Set(Object.values(fieldAliases).flat())].sort((a, b) => b.length - a.length).map((alias) => alias.split(/\s+/).map(escapeRegExp).join('\\s+')).join('|')})\\s*[:：]\\s*`, 'giu');

function cleanProductName(value: string) {
  return value.replace(/^\s*\d+[.)-]\s*/, '').replace(/\s*[.)-]\s*\d+\s*$/, '').trim();
}

function parseLabeledProductRow(cells: string[]) {
  const row: Record<keyof typeof fieldAliases, string> = {
    name: '', price: '', stock_quantity: '', barcode: '', sku: '', description: '', category: '', cost: '', brand: '', unit: '',
    discount_price: '', tax_rate: '', preparation_minutes: '', specifications_json: '', images_json: '', is_available: '', is_featured: '',
  };
  let matched = 0;
  for (const rawCell of cells) {
    const cell = rawCell.trim();
    const labeledMatches = [...cell.matchAll(labeledFieldsPattern)];
    if (labeledMatches.length) {
      labeledMatches.forEach((match, index) => {
        const field = fieldFor(match[2]);
        if (!field) return;
        const start = (match.index ?? 0) + match[0].length;
        const end = labeledMatches[index + 1]?.index ?? cell.length;
        row[field] = cell.slice(start, end).replace(/^[\s|,;:]+|[\s|,;:]+$/g, '').trim();
        matched++;
      });
      continue;
    }
    const separator = Math.max(cell.indexOf(':'), cell.indexOf('\uff1a'));
    if (separator < 1) {
      const name = cell.replace(/^\s*\d+[.)-]\s*/, '').replace(/\s*[.)-]\d+\s*$/, '').trim();
      if (name && !/^[\d.,-]+$/.test(name)) row.name = name;
      continue;
    }
    const left = cell.slice(0, separator).trim();
    const right = cell.slice(separator + 1).trim();
    const fieldOnRight = fieldFor(right);
    const field = fieldFor(left) ?? fieldOnRight;
    if (!field) continue;
    row[field] = fieldOnRight
      ? left.replace(/[A-Za-z]+/g, (run) => [...run].reverse().join('')).replace(/\d+/g, (run) => [...run].reverse().join(''))
      : right;
    matched++;
  }
  return matched >= 2 && row.name && row.price ? row : null;
}

export function parseProductTable(text: string): ParsedProductRow[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\u00a0/g, ' ')).filter((line) => line.trim().length > 0);
  const labeledBlocks: string[][] = [];
  let labeledBlock: string[] = [];
  const flushLabeledBlock = () => {
    if (labeledBlock.length) labeledBlocks.push(labeledBlock);
    labeledBlock = [];
  };
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) { flushLabeledBlock(); continue; }
    const matches = [...line.matchAll(labeledFieldsPattern)];
    if (!matches.length) {
      if (labeledBlock.length) labeledBlock.push(line);
      continue;
    }
    const startsNextProduct = matches.some((match) => fieldFor(match[2]) === 'name')
      && labeledBlock.some((entry) => [...entry.matchAll(labeledFieldsPattern)].some((match) => fieldFor(match[2]) === 'name'));
    if (startsNextProduct) flushLabeledBlock();
    labeledBlock.push(line);
  }
  flushLabeledBlock();
  const labeledRows: ParsedProductRow[] = [];
  for (const block of labeledBlocks) {
    const labeled = parseLabeledProductRow(block);
    if (!labeled) continue;
    const price = normalizeImportNumber(labeled.price);
    const stock = normalizeImportDigits(labeled.stock_quantity).replace(/[^0-9.-]/g, '');
    const warnings: string[] = [];
    if (!price || !Number.isFinite(Number(price))) warnings.push('invalid price');
    if (stock === '' || !/^\d+$/.test(stock)) warnings.push('invalid quantity');
    labeledRows.push({ ...labeled, name: cleanProductName(labeled.name), price, stock_quantity: stock, cost: normalizeImportNumber(labeled.cost), discount_price: normalizeImportNumber(labeled.discount_price), tax_rate: normalizeImportNumber(labeled.tax_rate), preparation_minutes: normalizeImportDigits(labeled.preparation_minutes).replace(/[^0-9]/g, ''), is_available: labeled.is_available.toLowerCase(), is_featured: labeled.is_featured.toLowerCase(), row_number: labeledRows.length + 1, warnings });
  }
  if (labeledRows.length) return labeledRows;
  let headers: { field: keyof typeof fieldAliases; index: number }[] = [];
  const output: ParsedProductRow[] = [];
  let rowNumber = 0;
  for (const line of lines) {
    const normalizedLine = line.includes('\t') ? line : line.trim();
    const cells = normalizedLine.includes('\t') ? normalizedLine.split('\t').map((cell) => cell.trim()) : normalizedLine.split(/\s*\|\s*|\s{2,}/).map((cell) => cell.trim());
    const recognized = cells.map((cell, index) => ({ field: fieldFor(cell), index })).filter((entry): entry is { field: keyof typeof fieldAliases; index: number } => entry.field !== null);
    if (recognized.some((entry) => entry.field === 'name') && recognized.some((entry) => entry.field === 'price')) {
      headers = recognized; continue;
    }
    if (headers.length < 2) {
      const labeled = parseLabeledProductRow(cells);
      if (!labeled) continue;
      const price = normalizeImportNumber(labeled.price);
      const stock = normalizeImportDigits(labeled.stock_quantity).replace(/[^0-9.-]/g, '');
      const warnings: string[] = [];
      if (!price || !Number.isFinite(Number(price))) warnings.push('invalid price');
      if (stock === '' || !/^\d+$/.test(stock)) warnings.push('invalid quantity');
      output.push({
        ...labeled, price, stock_quantity: stock, cost: normalizeImportNumber(labeled.cost),
        discount_price: normalizeImportNumber(labeled.discount_price), tax_rate: normalizeImportNumber(labeled.tax_rate),
        preparation_minutes: normalizeImportDigits(labeled.preparation_minutes).replace(/[^0-9]/g, ''),
        is_available: labeled.is_available.toLowerCase(), is_featured: labeled.is_featured.toLowerCase(),
        row_number: ++rowNumber, warnings,
      });
      continue;
    }
    const cellsForRow = cells;
    const requiredHeaderIndex = Math.max(...headers.filter(({ field }) => field === 'name' || field === 'price' || field === 'stock_quantity').map(({ index }) => index));
    if (cellsForRow.length <= requiredHeaderIndex) continue;
    const row = Object.fromEntries(headers.map(({ field, index }) => [field, cellsForRow[index] ?? ''])) as Record<keyof typeof fieldAliases, string>;
    rowNumber++;
    const name = cleanProductName(row.name ?? '');
    const price = normalizeImportNumber(row.price ?? '');
    const stock = normalizeImportDigits(row.stock_quantity ?? '').replace(/[^0-9.-]/g, '');
    const warnings:string[]=[];
    if(!name)warnings.push('اسم المنتج مفقود');
    if(name.length>160)warnings.push('اسم المنتج يتجاوز الحد المسموح');
    if(!price||!Number.isFinite(Number(price)))warnings.push('السعر مفقود أو غير واضح');
    if(stock===''||!/^\d+$/.test(stock))warnings.push('الكمية مفقودة أو غير صحيحة');
    output.push({
      name, price, stock_quantity: stock, barcode: row.barcode?.trim() ?? '', sku: row.sku?.trim() ?? '',
      description: row.description?.trim() ?? '', category: row.category?.trim() ?? '', cost: normalizeImportNumber(row.cost ?? ''),
      brand: row.brand?.trim() ?? '', unit: row.unit?.trim() ?? '',
      discount_price: normalizeImportNumber(row.discount_price ?? ''), tax_rate: normalizeImportNumber(row.tax_rate ?? ''),
      preparation_minutes: normalizeImportDigits(row.preparation_minutes ?? '').replace(/[^0-9]/g, ''),
      specifications_json: row.specifications_json?.trim() ?? '', images_json: row.images_json?.trim() ?? '',
      is_available: row.is_available?.trim().toLowerCase() ?? '', is_featured: row.is_featured?.trim().toLowerCase() ?? '',
      row_number: rowNumber, warnings,
    });
  }
  return output;
}

function excelCellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return String(value);
  const cell = value as { text?: unknown; richText?: { text?: unknown }[]; result?: unknown };
  if (Array.isArray(cell.richText)) return cell.richText.map((part) => String(part.text ?? '')).join('');
  if (typeof cell.text === 'string') return cell.text;
  if (cell.result !== undefined) return excelCellText(cell.result);
  return '';
}

export async function extractProductRowsFromExcel(bytes: Uint8Array) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  if (!workbook.worksheets.length) throw new Error('Workbook has no worksheet');

  const allRows: ParsedProductRow[] = [];
  let textLength = 0;
  for (const worksheet of workbook.worksheets) {
    if (worksheet.rowCount > 10_001 || worksheet.columnCount > 32) throw new Error('Workbook exceeds import limits');
    const matrix: string[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const values = (row.values as unknown[]).slice(1).map(excelCellText);
      while (values.length && !values[values.length - 1]?.trim()) values.pop();
      const y = row.number - 1;
      matrix[y] = values.map((value) => value.trim());
    });

    textLength += matrix.reduce((sum, row) => sum + (row?.join(' ').length ?? 0), 0);
    let headerRow = -1;
    let nameColumn = -1;
    let priceColumn = -1;
    let stockColumn = -1;
    let columnFields: (keyof typeof fieldAliases | null)[] = [];
    for (let y = 0; y < matrix.length; y++) {
      const row = matrix[y];
      if (!row) continue;
      const nameIndex = row.findIndex((cell) => ['الصنف','اسم الصنف','المنتج','اسم المنتج','product','product name','item','item name','name'].some((alias) => canonical(alias) === canonical(cell)));
      const priceIndex = row.findIndex((cell) => /السعر|سعر(?:\s*البيع)?|sale\s*price|selling\s*price|price/iu.test(cell));
      const stockIndex = row.findIndex((cell) => /^(?:الكمية|المخزون|quantity|qty|stock)$/iu.test(canonical(cell)));
      if (nameIndex >= 0 && priceIndex >= 0) {
        headerRow = y;
        nameColumn = nameIndex;
        priceColumn = priceIndex;
        stockColumn = stockIndex;
        columnFields = row.map((cell) => fieldFor(cell));
        break;
      }
    }
    if (headerRow < 0) continue;

    for (let y = headerRow + 1; y < matrix.length; y++) {
      const row = matrix[y];
      if (!row) continue;
      const name = cleanProductName(row[nameColumn] ?? '');
      if (!name) continue;
      if (/^(?:م|الإجمالي|المجموع|total)$/iu.test(name)) continue;
      const rawPrice = row[priceColumn] ?? '';
      const priceOptions = parseImportPrices(rawPrice);
      const rawStock = stockColumn >= 0 ? normalizeImportDigits(row[stockColumn] ?? '').replace(/[^0-9]/g, '') : '';
      const stockQuantityMissing = !rawStock;
      const fieldValue = (field: keyof typeof fieldAliases) => {
        const index = columnFields.findIndex((columnField) => columnField === field);
        return index >= 0 ? row[index] ?? '' : '';
      };
      const warnings: string[] = [];
      if (!priceOptions.length) warnings.push('السعر مفقود أو غير واضح');

      allRows.push({
        name,
        price: priceOptions[0] ?? '',
        price_options: priceOptions,
        stock_quantity: rawStock || '0',
        stock_quantity_missing: stockQuantityMissing,
        barcode: fieldValue('barcode').trim(),
        sku: fieldValue('sku').trim(),
        description: fieldValue('description').trim(),
        category: fieldValue('category').trim() || worksheet.name,
        source_sheet: worksheet.name,
        cost: normalizeImportNumber(fieldValue('cost')),
        brand: fieldValue('brand'),
        unit: fieldValue('unit'),
        discount_price: normalizeImportNumber(fieldValue('discount_price')),
        tax_rate: normalizeImportNumber(fieldValue('tax_rate')),
        preparation_minutes: normalizeImportDigits(fieldValue('preparation_minutes')).replace(/[^0-9]/g, ''),
        specifications_json: '',
        images_json: '',
        is_available: fieldValue('is_available').trim().toLowerCase() || 'true',
        is_featured: fieldValue('is_featured').trim().toLowerCase() || 'false',
        row_number: allRows.length + 1,
        warnings,
      });
    }
  }
  if (!allRows.length) {
    const firstData = workbook.worksheets
      .flatMap((worksheet) => worksheet.getRows(1, worksheet.rowCount)?.flatMap((row) => (row.values as unknown[]).slice(1).map(excelCellText)) ?? [])
      .filter((value) => value.trim());
    if (firstData.length) {
      const text = firstData.join('\n');
      const fallback = parseProductTable(text);
      if (fallback.length) return { rows: fallback, pageCount: workbook.worksheets.length, textLength: text.length };
    }
  }
  return { rows: allRows, pageCount: workbook.worksheets.length, textLength };
}

export function extractProductRowsFromLegacyExcel(bytes: Uint8Array) {
  const workbook = XLSX.read(Buffer.from(bytes), { type: 'buffer', cellDates: false });
  if (!workbook.SheetNames.length) throw new Error('Workbook has no worksheet');
  const allRows: ParsedProductRow[] = [];
  let textLength = 0;
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false,
    }).map((row) => row.map((cell) => String(cell ?? '').trim()));
    textLength += matrix.reduce((sum, row) => sum + row.join(' ').length, 0);
    let headerRow = -1;
    let nameColumn = -1;
    let priceColumn = -1;
    let stockColumn = -1;
    let columnFields: (keyof typeof fieldAliases | null)[] = [];
    for (let y = 0; y < matrix.length; y++) {
      const row = matrix[y];
      const nameIndex = row.findIndex((cell) => ['الصنف','اسم الصنف','المنتج','اسم المنتج','product','product name','item','item name','name'].some((alias) => canonical(alias) === canonical(cell)));
      const priceIndex = row.findIndex((cell) => /السعر|سعر(?:\s*البيع)?|sale\s*price|selling\s*price|price/iu.test(cell));
      const stockIndex = row.findIndex((cell) => /^(?:الكمية|المخزون|quantity|qty|stock)$/iu.test(canonical(cell)));
      if (nameIndex >= 0 && priceIndex >= 0) {
        headerRow = y;
        nameColumn = nameIndex;
        priceColumn = priceIndex;
        stockColumn = stockIndex;
        columnFields = row.map((cell) => fieldFor(cell));
        break;
      }
    }
    if (headerRow < 0) continue;
    for (let y = headerRow + 1; y < matrix.length; y++) {
      const row = matrix[y];
      if (!row) continue;
      const name = cleanProductName(row[nameColumn] ?? '');
      if (!name || /^(?:م|الإجمالي|المجموع|total)$/iu.test(name)) continue;
      const priceOptions = parseImportPrices(row[priceColumn] ?? '');
      const rawStock = stockColumn >= 0 ? normalizeImportDigits(row[stockColumn] ?? '').replace(/[^0-9]/g, '') : '';
      const stockQuantityMissing = !rawStock;
      const fieldValue = (field: keyof typeof fieldAliases) => {
        const index = columnFields.findIndex((columnField) => columnField === field);
        return index >= 0 ? row[index] ?? '' : '';
      };
      allRows.push({
        name,
        price: priceOptions[0] ?? '',
        price_options: priceOptions,
        stock_quantity: rawStock || '0',
        stock_quantity_missing: stockQuantityMissing,
        barcode: fieldValue('barcode').trim(),
        sku: fieldValue('sku').trim(),
        description: fieldValue('description').trim(),
        category: fieldValue('category').trim() || sheetName,
        source_sheet: sheetName,
        cost: normalizeImportNumber(fieldValue('cost')),
        brand: fieldValue('brand'),
        unit: fieldValue('unit'),
        discount_price: normalizeImportNumber(fieldValue('discount_price')),
        tax_rate: normalizeImportNumber(fieldValue('tax_rate')),
        preparation_minutes: normalizeImportDigits(fieldValue('preparation_minutes')).replace(/[^0-9]/g, ''),
        specifications_json: '',
        images_json: '',
        is_available: fieldValue('is_available').trim().toLowerCase() || 'true',
        is_featured: fieldValue('is_featured').trim().toLowerCase() || 'false',
        row_number: allRows.length + 1,
        warnings: priceOptions.length ? [] : ['السعر مفقود أو غير واضح'],
      });
    }
  }
  if (allRows.length > 10_000) throw new Error('Workbook exceeds import limits');
  return { rows: allRows, pageCount: workbook.SheetNames.length, textLength };
}

export function normalizeProductPdfText(value: string) {
  const visualArabicOrder = /[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(value);
  const normalized = value.normalize('NFKC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  return visualArabicOrder
    ? normalized.replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s]+/g, (run) => [...run].reverse().join(''))
    : normalized;
}

async function extractTextFromPdf(pdf: PdfDocument) {
  const pageTexts: string[] = [];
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
    pageTexts.push([...grouped.entries()].sort(([a], [b]) => b - a).map(([, row]) => row.sort((a, b) => a.x - b.x).map((item) => normalizeProductPdfText(item.text)).join('  ')).join('\n'));
    page.cleanup();
  }
  return pageTexts.join('\n');
}

async function extractOcrTextFromPdf(pdf: PdfDocument) {
  if (pdf.numPages > MAX_OCR_PAGES) throw new Error('pdf_ocr_page_limit');
  let worker: Awaited<ReturnType<typeof Tesseract.createWorker>> | null = null;
  const pages: string[] = [];
  try {
    const langPath = await localTessdataPath();
    worker = await Tesseract.createWorker('ara+eng', Tesseract.OEM.LSTM_ONLY, {
      langPath,
      cachePath: langPath,
      cacheMethod: 'none',
      gzip: true,
    });
    await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '200' });
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2.2, Math.sqrt(12_000_000 / (base.width * base.height)));
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({
        canvas: null,
        canvasContext: context as unknown as CanvasRenderingContext2D,
        viewport,
        background: '#fff',
      }).promise;
      const { data } = await worker.recognize(canvas.toBuffer('image/png'), { rotateAuto: true });
      pages.push(normalizeProductPdfText(data.text));
      page.cleanup();
    }
    return pages.join('\n');
  } catch (error) {
    if (error instanceof Error && error.message === 'pdf_ocr_page_limit') throw error;
    console.error('Scanned product PDF OCR failed', error);
    throw new Error('pdf_ocr_failed', { cause: error });
  } finally {
    if (worker) await worker.terminate();
  }
}

export async function extractProductRowsFromPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, useSystemFonts: true });
  const pdf = await task.promise;
  try {
    const text = await extractTextFromPdf(pdf);
    let rows = parseProductTable(text);
    if (!rows.length) {
      const ocrText = await extractOcrTextFromPdf(pdf);
      rows = parseProductTable(ocrText);
      return { rows, pageCount: pdf.numPages, textLength: text.length + ocrText.length };
    }
    return { rows, pageCount: pdf.numPages, textLength: text.length };
  } finally {
    await task.destroy();
  }
}
