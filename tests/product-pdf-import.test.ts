import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import ExcelJS from 'exceljs';
import { extractProductRowsFromPdf, normalizeImportDigits, normalizeImportNumber, parseProductTable } from '../src/lib/product-pdf-import';
import { csvProducts, pdfProducts, xlsxProducts } from '../src/lib/product-export';

test('maps alternative English and Arabic headers and preserves string codes with leading zeroes',()=>{
 const rows=parseProductTable('اسم المنتج  سعر البيع  الكمية  الباركود  كود المنتج\nقهوة عربية  12.50  9  0012345  0008');
 assert.equal(rows.length,1);assert.equal(rows[0].name,'قهوة عربية');assert.equal(rows[0].price,'12.50');assert.equal(rows[0].barcode,'0012345');assert.equal(rows[0].sku,'0008');
});
test('parses product files with more than 500 rows without truncation',()=>{
 const content=['name\tprice\tquantity',...Array.from({length:1200},(_,index)=>`Product ${index+1}\t1.00\t1`)].join('\n');
 const rows=parseProductTable(content);
 assert.equal(rows.length,1200);assert.equal(rows[1199].row_number,1200);
});
test('normalizes Arabic and Persian numerals and decimal punctuation',()=>assert.equal(normalizeImportDigits('١٢٣٫٥٠'),'123.50'));
test('normalizes localized thousands and decimal separators without guessing price values',()=>{assert.equal(normalizeImportNumber('1,234.50'),'1234.50');assert.equal(normalizeImportNumber('١٬٢٣٤٫٥٠'),'1234.50');assert.equal(normalizeImportNumber('12,5'),'12.5')});
test('extracts text product tables across multiple PDF pages',async()=>{
 const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);
 for(const values of [['Product','Price','Quantity','Barcode','SKU','Coffee','12.50','9','0012345','0008'],['Product','Price','Quantity','Barcode','SKU','Tea','4.00','3','000777','0009']]){
  const page=doc.addPage();values.slice(0,5).forEach((v,i)=>page.drawText(v,{x:30+i*110,y:700,font,size:12}));values.slice(5).forEach((v,i)=>page.drawText(v,{x:30+i*110,y:680,font,size:12}));
 }
 const result=await extractProductRowsFromPdf(new Uint8Array(await doc.save()));assert.equal(result.pageCount,2);assert.deepEqual(result.rows.map(r=>r.name),['Coffee','Tea']);assert.equal(result.rows[1].barcode,'000777');
});
test('extracts more than 500 products from a many-page PDF without truncating rows',async()=>{
 const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);const total=1200;
 for(let start=0;start<total;start+=45){const page=doc.addPage();['Product','Price','Quantity','Barcode','SKU','Category'].forEach((value,column)=>page.drawText(value,{x:14+column*98,y:795,font,size:8}));for(let index=start;index<Math.min(total,start+45);index++){const values=[`Item ${String(index+1).padStart(4,'0')}`,'3.25','2',`001${String(index+1).padStart(4,'0')}`,`SKU${String(index+1).padStart(4,'0')}`,'Product tests'];values.forEach((value,column)=>page.drawText(value,{x:14+column*98,y:777-(index-start)*16,font,size:8}));}}
 const parsed=await extractProductRowsFromPdf(new Uint8Array(await doc.save()));assert.equal(parsed.rows.length,total);assert.equal(parsed.rows[1199].sku,'SKU1200');
});
test('extracts more than 500 products from a many-page PDF without truncating rows',async()=>{
 const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);const total=1200;
 for(let start=0;start<total;start+=45){const page=doc.addPage();['Product','Price','Quantity','Barcode','SKU','Category'].forEach((value,column)=>page.drawText(value,{x:14+column*98,y:795,font,size:8}));for(let index=start;index<Math.min(total,start+45);index++){const values=[`Item ${String(index+1).padStart(4,'0')}`,'3.25','2',`001${String(index+1).padStart(4,'0')}`,`SKU${String(index+1).padStart(4,'0')}`,'Product tests'];values.forEach((value,column)=>page.drawText(value,{x:14+column*98,y:777-(index-start)*16,font,size:8}));}}
 const parsed=await extractProductRowsFromPdf(new Uint8Array(await doc.save()));assert.equal(parsed.rows.length,total);assert.equal(parsed.rows[1199].sku,'SKU1200');
});
test('generates parseable CSV, XLSX and PDF exports',async()=>{
 const rows=[{name:{ar:'قهوة',en:'Coffee'},description:{ar:'وصف'},price:2.5,stock_quantity:4,barcode:'0009',sku:'001',category:{ar:'مشروبات'},is_available:true}];
 assert.match(csvProducts(rows),/0009/);const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await xlsxProducts(rows,'متجر')) as never);assert.equal(book.worksheets[0].getRow(3).getCell(7).value,'001');
 const pdf=await PDFDocument.load(await pdfProducts(rows,'Matjark'));assert.equal(pdf.getPageCount(),1);
});


