import ExcelJS from 'exceljs';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import bidiFactory from 'bidi-js';

export type ExportProduct = Record<string, unknown> & { name?: unknown; description?: unknown; category?: unknown };
const fields = ['name','description','price','discount_price','stock_quantity','barcode','sku','category','cost','brand','unit','tax_rate','preparation_minutes','is_available','is_featured'] as const;
const fieldLabels:Record<typeof fields[number],string>={name:'اسم المنتج',price:'السعر',discount_price:'سعر الخصم',cost:'التكلفة',stock_quantity:'الكمية',barcode:'الباركود',sku:'رمز المنتج',category:'التصنيف',description:'الوصف',brand:'العلامة التجارية',unit:'الوحدة',is_available:'متاح',is_featured:'مميز',tax_rate:'نسبة الضريبة',preparation_minutes:'مدة التحضير بالدقائق'};
const require=createRequire(import.meta.url);const arabicReshaper=require('arabic-reshaper') as {convertArabic:(value:string)=>string};const bidi=bidiFactory();
function localized(value: unknown) { if (value && typeof value === 'object') { const v=value as Record<string, unknown>; return String(v.ar ?? v.en ?? ''); } return String(value ?? ''); }
function fieldValue(row:ExportProduct,field:typeof fields[number]){
  if(field==='name'||field==='description')return localized(row[field]);
  if(field==='category')return localized(row.category);
  if(field==='cost'||field==='brand'||field==='unit'){const specs=row.specifications as Record<string,unknown>|null|undefined;return specs?.[field]??'';}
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
  const fontPath=join(process.cwd(),'public','fonts','Amiri-Regular.ttf');
  const font=await doc.embedFont(await readFile(fontPath),{subset:true});
  const pageSize:[number,number]=[842,595]; let page=doc.addPage(pageSize); let y=560;
  const draw=(input:string,size=9)=>{const shaped=arabicReshaper.convertArabic(input);const text=bidi.getReorderedString(shaped,bidi.getEmbeddingLevels(shaped,'rtl'));page.drawText(text,{x:810-font.widthOfTextAtSize(text,size),y,size,font,color:rgb(0.12,0.15,0.19),maxWidth:778});};
  const columns=[
    {key:'category',label:'التصنيف',width:82},
    {key:'barcode',label:'الباركود',width:95},
    {key:'sku',label:'SKU',width:72},
    {key:'stock_quantity',label:'الكمية',width:60},
    {key:'discount_price',label:'سعر الخصم',width:72},
    {key:'price',label:'السعر',width:65},
    {key:'description',label:'الوصف',width:165},
    {key:'name',label:'اسم المنتج',width:167},
  ] as const;
  const drawCell=(value:unknown,x:number,width:number,size:number,color=rgb(0.12,0.15,0.19))=>{
    const input=String(value??'').replaceAll('\r',' ').replaceAll('\n',' ');
    const shaped=arabicReshaper.convertArabic(input);
    const text=/[\u0600-\u06ff]/i.test(input)?bidi.getReorderedString(shaped,bidi.getEmbeddingLevels(shaped,'rtl')):input;
    const textWidth=Math.min(font.widthOfTextAtSize(text,size),width-8);
    page.drawText(text,{x:x+width-textWidth-4,y,size,font,color,maxWidth:width-8});
  };
  const drawTableHeader=()=>{
    page.drawRectangle({x:32,y:y-5,width:778,height:20,color:rgb(0.94,0.96,0.91),borderColor:rgb(0.83,0.87,0.78),borderWidth:0.5});
    let x=32; for(const column of columns){drawCell(column.label,x,column.width,8,rgb(0.18,0.27,0.1));x+=column.width;} y-=20;
  };
  const drawPageHeader=(title:string)=>{draw(title,14);y-=24;draw('عدد المنتجات: '+rows.length+'  |  تاريخ التصدير: '+new Date().toLocaleDateString('ar-EG'),9);y-=25;drawTableHeader();};
  drawPageHeader(reportTitle);
  for(const row of rows) {
    if(y<36){page=doc.addPage(pageSize);y=560;drawPageHeader(reportTitle);}
    const values:Record<string,unknown>={name:localized(row.name).slice(0,45),description:localized(row.description).slice(0,45),price:row.price,discount_price:row.discount_price,stock_quantity:row.stock_quantity,sku:row.sku,barcode:row.barcode,category:localized(row.category)};
    let x=32;for(const column of columns){drawCell(values[column.key],x,column.width,8);x+=column.width;}
    page.drawLine({start:{x:32,y:y-5},end:{x:810,y:y-5},thickness:0.35,color:rgb(0.88,0.89,0.86)});y-=17;
  }
  return Buffer.from(await doc.save());
}