import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import ExcelJS from 'exceljs';
import { join } from 'node:path';
import { extractProductRowsFromExcel, extractProductRowsFromPdf, normalizeImportDigits, normalizeImportNumber, normalizeProductPdfText, parseProductTable } from '../src/lib/product-pdf-import';
import { csvProducts, pdfProducts, xlsxProducts } from '../src/lib/product-export';
import { normalizeAdminProductCsvHeaders } from '../src/lib/admin-product-import';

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
test('accepts localized admin product CSV headers and preserves legacy English headers',()=>{assert.deepEqual(normalizeAdminProductCsvHeaders(['معرف المتجر','اسم المنتج','رمز SKU','الصور (JSON)','الصور','المواصفات','VENDOR_ID']),['vendor_id','name','sku','images_json','images_json','specifications_json','vendor_id'])});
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
test('reads product fields from a scanned Arabic PDF page with OCR',async()=>{
 GlobalFonts.registerFromPath(join(process.cwd(),'public','fonts','Amiri-Regular.ttf'),'Amiri');
 const canvas=createCanvas(1800,900);const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.fillStyle='#111';context.font='72px Amiri';
 context.fillText('Name: قهوة عربية',100,150);context.fillText('Price: 120.50',100,310);context.fillText('Quantity: 9',100,470);context.fillText('Barcode: 0012345',100,630);context.fillText('SKU: COF-001',100,790);
 const doc=await PDFDocument.create();const page=doc.addPage([595,842]);const image=await doc.embedPng(canvas.toBuffer('image/png'));page.drawImage(image,{x:35,y:360,width:525,height:263});
 const result=await extractProductRowsFromPdf(new Uint8Array(await doc.save()));
 assert.equal(result.pageCount,1);assert.equal(result.rows.length,1);assert.match(result.rows[0].name,/قهوة|Coffee/i);assert.equal(result.rows[0].price,'120.50');assert.equal(result.rows[0].stock_quantity,'9');assert.equal(result.rows[0].barcode,'0012345');assert.equal(result.rows[0].sku,'COF-001');
});
test('generates parseable CSV, XLSX and PDF exports',async()=>{
 const rows=[{name:{ar:'قهوة',en:'Coffee'},description:{ar:'وصف'},price:2.5,stock_quantity:4,barcode:'0009',sku:'001',category:{ar:'مشروبات'},is_available:true}];
 assert.match(csvProducts(rows),/اسم المنتج/);assert.match(csvProducts(rows),/0009/);const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await xlsxProducts(rows,'متجر')) as never);assert.equal(book.worksheets[0].name,'المنتجات');assert.equal(book.worksheets[0].getRow(2).getCell(1).value,'اسم المنتج');assert.equal(book.worksheets[0].getRow(3).getCell(7).value,'001');
 const pdf=await PDFDocument.load(await pdfProducts(rows,'Matjark'));assert.equal(pdf.getPageCount(),1);
});
test('accepts name-and-price-only Excel sheets using sheet names as categories',async()=>{
 const book=new ExcelJS.Workbook();
 const coffee=book.addWorksheet('قهوة');
 coffee.addRow(['اسم المنتج','السعر']); coffee.addRow(['قهوة عربية',30]); coffee.addRow(['كابتشينو','35']);
 const sweets=book.addWorksheet('حلويات');
 sweets.addRow(['اسم المنتج','السعر']); sweets.addRow(['كنافة','80 / 110 / 150']);
 const buffer=new Uint8Array(await book.xlsx.writeBuffer());
 const result=await extractProductRowsFromExcel(buffer);
 assert.equal(result.rows.length,3);
 assert.deepEqual([...new Set(result.rows.map((row)=>row.category))],['قهوة','حلويات']);
 assert.equal(result.rows[0].stock_quantity_missing,true);
 assert.equal(result.rows[0].barcode,'');
 assert.equal(result.rows[0].sku,'');
 assert.deepEqual(result.rows[2].price_options?.map((option)=>option.price),['80','110','150']);
 assert.match(result.rows[2].price_options?.[0].name ?? '',/خيار مؤقت/);
});

test('reads every menu category sheet and preserves repeated and multiple prices',async()=>{
 const { readFile } = await import('node:fs/promises');
 const bytes=new Uint8Array(await readFile(join(process.cwd(),'tests','fixtures','menu_hulw_allaban.xlsx')));
 const result=await extractProductRowsFromExcel(bytes);
 const categories=[...new Set(result.rows.map((row)=>row.category))];
 assert.equal(result.pageCount,16);
 assert.equal(categories.length,15);
 assert.equal(result.rows.length,112);
 assert.ok(categories.includes('أرز باللبن'));
 assert.ok(categories.includes('مدلعة'));
 assert.ok(categories.includes('كنافة'));
 assert.ok(categories.includes('تورت حسب الطلب'));
 assert.equal(result.rows.find((row)=>row.category==='أرز باللبن' && row.name==='سادة')?.price,'30');
 const knafeh=result.rows.filter((row)=>row.category==='كنافة');
 assert.equal(knafeh.find((row)=>row.name==='نابلسية')?.price_options?.length,6);
 assert.deepEqual(knafeh.find((row)=>row.name==='نابلسية')?.price_options?.map((option)=>option.price),['80','110','150','200','250','300']);
 const cakes=result.rows.filter((row)=>row.category==='تورت حسب الطلب' && row.name==='تورتة');
 assert.equal(cakes.length,1);
 assert.deepEqual(cakes[0].price_options?.map((option)=>option.price),['180','250','300','350','400','450']);
 assert.ok(result.rows.some((row)=>row.category==='أصناف حلو اللبن' && (row.price_options?.length ?? 0)>1));
});
test('groups exact repeated product rows into named price options without merging similar names or codes',async()=>{
 const book=new ExcelJS.Workbook();
 const sheet=book.addWorksheet('مشروبات');
 sheet.addRow(['اسم المنتج','الحجم','السعر','الباركود']);
 sheet.addRow(['كابتشينو','صغير',40,'']);
 sheet.addRow(['كابتشينو','وسط',50,'']);
 sheet.addRow(['كابتشينو','كبير',60,'']);
 sheet.addRow(['كابتشينو مثلج','كبير',60,'']);
 sheet.addRow(['كابتشينو','عائلي',70,'DIFFERENT']);
 const result=await extractProductRowsFromExcel(new Uint8Array(await book.xlsx.writeBuffer()));
 const cappuccino=result.rows.find((row)=>row.name==='كابتشينو');
 assert.equal(cappuccino?.price,'40');
 assert.deepEqual(cappuccino?.price_options?.map((option)=>[option.name,option.price]),[['صغير','40'],['وسط','50'],['كبير','60']]);
 assert.equal(result.rows.some((row)=>row.name==='كابتشينو مثلج'),true);
 assert.equal(result.rows.filter((row)=>row.name==='كابتشينو').length,2);
});
test('preserves same-price repeated products and warns on duplicate option prices',async()=>{
 const book=new ExcelJS.Workbook();
 const sheet=book.addWorksheet('قهوة');
 sheet.addRow(['اسم المنتج','السعر']);
 sheet.addRow(['قهوة تركي',40]);
 sheet.addRow(['قهوة تركي',40]);
 sheet.addRow(['لاتيه','صغير 40 / وسط 40 / كبير 60']);
 const result=await extractProductRowsFromExcel(new Uint8Array(await book.xlsx.writeBuffer()));
 assert.equal(result.rows.filter((row)=>row.name==='قهوة تركي').length,2);
 const latte=result.rows.find((row)=>row.name==='لاتيه');
 assert.deepEqual(latte?.price_options?.map((option)=>[option.name,option.price]),[['صغير','40'],['وسط','40'],['كبير','60']]);
 assert.ok(latte?.warnings.some((warning)=>warning.includes('أسعار مكررة')));
});
test('reads labelled size columns in PDFs and keeps the single-price shape unchanged',()=>{
 const rows=parseProductTable('Product  Size  Price\nLatte  Small  35\nLatte  Medium  45\nLatte  Large  55\nTea  Regular  20');
 const latte=rows.find((row)=>row.name==='Latte');
 assert.equal(latte?.price,'35');
 assert.deepEqual(latte?.price_options?.map((option)=>[option.name,option.price]),[['Small','35'],['Medium','45'],['Large','55']]);
 const tea=rows.find((row)=>row.name==='Tea');
 assert.equal(tea?.price,'20');
 assert.equal(tea?.price_options?.length,0);
});
test('round-trips Arabic product rows through Excel and PDF templates',async()=>{
 const rows=[{name:{ar:'قهوة عربية',en:'Arabic coffee'},description:{ar:'تحميص طازج'},price:120,discount_price:110,stock_quantity:10,barcode:'123456789',sku:'SAMPLE-001',category:{ar:'مشروبات'},tax_rate:14,preparation_minutes:5,images:['https://example.test/image.jpg'],specifications:{brand:'مثال'},is_available:true,is_featured:false}];
 const excel=await extractProductRowsFromExcel(new Uint8Array(await xlsxProducts(rows,'قالب استيراد المنتجات')));
 assert.equal(excel.rows.length,1);assert.equal(excel.rows[0].name,'قهوة عربية');assert.equal(excel.rows[0].price,'120');assert.equal(excel.rows[0].stock_quantity,'10');assert.equal(excel.rows[0].sku,'SAMPLE-001');assert.equal(excel.rows[0].barcode,'123456789');
 assert.equal(excel.rows[0].discount_price,'110');assert.equal(excel.rows[0].tax_rate,'14');assert.equal(excel.rows[0].preparation_minutes,'5');assert.equal(excel.rows[0].images_json,'');assert.equal(excel.rows[0].specifications_json,'');assert.equal(excel.rows[0].is_available,'true');assert.equal(excel.rows[0].is_featured,'false');
 const pdf=await extractProductRowsFromPdf(new Uint8Array(await pdfProducts(rows,'قالب استيراد المنتجات')));
 assert.equal(pdf.rows.length,1);assert.equal(pdf.rows[0].name,'قهوة عربية');assert.equal(pdf.rows[0].price,'120');assert.equal(pdf.rows[0].stock_quantity,'10');assert.equal(pdf.rows[0].sku,'SAMPLE-001');assert.equal(pdf.rows[0].barcode,'123456789');
 assert.equal(normalizeProductPdfText('قهوة عربية'),'قهوة عربية');
 assert.ok(csvProducts(rows).startsWith('\uFEFF'));
});


