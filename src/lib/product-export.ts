import ExcelJS from 'exceljs';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import bidiFactory from 'bidi-js';

export type ExportProduct = Record<string, unknown> & { name?: unknown; description?: unknown; category?: unknown };
const fields = ['name','price','discount_price','cost','stock_quantity','barcode','sku','category','description','brand','unit','images','specifications','is_available','tax_rate','preparation_minutes'] as const;
const fieldLabels:Record<typeof fields[number],string>={name:'اسم المنتج',price:'السعر',discount_price:'سعر الخصم',cost:'التكلفة',stock_quantity:'الكمية',barcode:'الباركود',sku:'رمز المنتج',category:'التصنيف',description:'الوصف',brand:'العلامة التجارية',unit:'الوحدة',images:'الصور',specifications:'المواصفات',is_available:'متاح',tax_rate:'نسبة الضريبة',preparation_minutes:'مدة التحضير بالدقائق'};
const require=createRequire(import.meta.url);const arabicReshaper=require('arabic-reshaper') as {convertArabic:(value:string)=>string};const bidi=bidiFactory();
function localized(value: unknown) { if (value && typeof value === 'object') { const v=value as Record<string, unknown>; return String(v.ar ?? v.en ?? ''); } return String(value ?? ''); }
function fieldValue(row:ExportProduct,field:typeof fields[number]){
  if(field==='name'||field==='description')return localized(row[field]);
  if(field==='category')return localized(row.category);
  if(field==='cost'||field==='brand'||field==='unit'){const specs=row.specifications as Record<string,unknown>|null|undefined;return specs?.[field]??'';}
  if(field==='images'||field==='specifications')return JSON.stringify(row[field]??(field==='images'?[]:{}));
  return row[field]??'';
}
export function csvProducts(rows: ExportProduct[]) {
  const cell=(value: unknown) => { let s=String(value??''); if (/^[\s\u0000-\u001f]*[=+@\-]/.test(s)) s=`'${s}`; return `"${s.replace(/"/g,'""')}"`; };
  return `\uFEFF${fields.map((field)=>cell(fieldLabels[field])).join(',')}\r\n${rows.map((r)=>fields.map((f)=>cell(fieldValue(r,f))).join(',')).join('\r\n')}`;
}
export async function xlsxProducts(rows: ExportProduct[], reportTitle: string) {
  const book=new ExcelJS.Workbook(); book.creator='MATJARK'; const sheet=book.addWorksheet('المنتجات');
  sheet.addRow([reportTitle]); sheet.addRow(fields.map((field)=>fieldLabels[field]));
  for (const r of rows) sheet.addRow(fields.map((f)=>fieldValue(r,f)));
  sheet.getRow(1).font={bold:true,size:14}; sheet.getRow(2).font={bold:true}; sheet.views=[{state:'frozen',ySplit:2}];
  sheet.columns=fields.map((key)=>({key,width:Math.min(38,Math.max(14,fieldLabels[key].length+4))}));
  return Buffer.from(await book.xlsx.writeBuffer());
}
export async function pdfProducts(rows: ExportProduct[], reportTitle: string) {
  const doc=await PDFDocument.create(); doc.registerFontkit(fontkit);
  const fontPath=join(process.cwd(),'node_modules','@fontsource','cairo','files','cairo-arabic-400-normal.woff');
  const font=await doc.embedFont(await readFile(fontPath),{subset:true});
  const pageSize:[number,number]=[842,595]; let page=doc.addPage(pageSize); let y=560;
  const draw=(input:string,size=10)=>{const shaped=arabicReshaper.convertArabic(input);const text=bidi.getReorderedString(shaped,bidi.getEmbeddingLevels(shaped,'rtl'));page.drawText(text,{x:810-font.widthOfTextAtSize(text,size),y,size,font,color:rgb(0.12,0.15,0.19),maxWidth:778});};
  draw(reportTitle,16); y-=24; draw(`عدد المنتجات: ${rows.length} · تاريخ التصدير: ${new Date().toLocaleDateString('ar-EG')}`,10); y-=24;
  for(const [i,row] of rows.entries()) {
    if(y<36){page=doc.addPage(pageSize);y=560;}
    const name=localized(row.name).replace(/[\r\n]/g,' ').slice(0,70);
    const line=`${i+1}. ${name} | السعر: ${row.price ?? ''} | الكمية: ${row.stock_quantity ?? ''} | الرمز: ${row.sku ?? ''} | الباركود: ${row.barcode ?? ''}`;
    draw(line,9); y-=16;
  }
  return Buffer.from(await doc.save());
}
