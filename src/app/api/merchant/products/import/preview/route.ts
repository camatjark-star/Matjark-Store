import { requireMerchant } from '@/lib/auth';
import { extractProductRowsFromExcel, extractProductRowsFromLegacyExcel, extractProductRowsFromPdf } from '@/lib/product-pdf-import';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
const MAX_BYTES=10*1024*1024;
const MAX_PAGES=1000;
const MAX_ROWS=10_000;
const CODE_BATCH_SIZE=100;
function hasForeignOrigin(request:Request){
  const origin=request.headers.get('origin');
  if(!origin)return false;
  try{return new URL(origin).origin!==new URL(request.url).origin;}catch{return true;}
}
export async function POST(request:Request){
  if(hasForeignOrigin(request))return Response.json({error:'الطلب غير صالح.'},{status:403});
  const {db,vendor}=await requireMerchant('/merchant/products/import');
  let form:FormData;try{form=await request.formData();}catch{return Response.json({error:'تعذر قراءة الملف.'},{status:400});}
  if(String(form.get('vendor_id')||'')!==vendor.id)return Response.json({error:'المتجر المحدد غير متاح لحسابك.'},{status:403});
  const file=form.get('file');if(!(file instanceof File))return Response.json({error:'اختر ملف Excel أو PDF.'},{status:400});
  if(file.size<10||file.size>MAX_BYTES)return Response.json({error:'حجم الملف يجب ألا يتجاوز 10 ميجابايت.'},{status:413});
  const extension=file.name.toLowerCase().split('.').pop();
  if(!['pdf','xlsx','xlsm','xls'].includes(extension||''))return Response.json({error:'الصيغ المدعومة هي PDF وExcel بصيغة XLSX أو XLS.'},{status:415});
  const bytes=new Uint8Array(await file.arrayBuffer());
  const isPdf=extension==='pdf';
  const hasPdfSignature=new TextDecoder().decode(bytes.slice(0,5))==='%PDF-';
  const hasExcelSignature=bytes[0]===0x50&&bytes[1]===0x4b;
  const hasLegacyExcelSignature=bytes[0]===0xd0&&bytes[1]===0xcf&&bytes[2]===0x11&&bytes[3]===0xe0;
  if((isPdf&&!hasPdfSignature)||(!isPdf&&!hasExcelSignature&&!hasLegacyExcelSignature))return Response.json({error:'محتوى الملف لا يطابق الصيغة المختارة.'},{status:415});
  let result:Awaited<ReturnType<typeof extractProductRowsFromPdf>>;
  try{
    result=isPdf?await extractProductRowsFromPdf(bytes):(extension==='xls'?extractProductRowsFromLegacyExcel(bytes):await extractProductRowsFromExcel(bytes));
  }catch(error){
    if(error instanceof Error&&['pdf_ocr_page_limit','pdf_ocr_failed'].includes(error.message))return Response.json({error:error.message},{status:error.message==='pdf_ocr_page_limit'?413:422});
    console.error('Merchant product file extraction failed',error);
    return Response.json({error:'تعذر قراءة الملف. تحقق أنه غير تالف، وأن Excel بصيغة XLSX أو XLSM.'},{status:422});
  }
  if(result.pageCount>MAX_PAGES)return Response.json({error:`الحد الأقصى ${MAX_PAGES} صفحة لكل ملف.`},{status:413});
  if(result.rows.length>MAX_ROWS)return Response.json({error:`الحد الأقصى ${MAX_ROWS.toLocaleString('ar-EG')} صف لكل ملف.`},{status:413});
  if(!result.rows.length)return Response.json({error:isPdf?'لم نعثر على بيانات منتجات واضحة. تحقق من جودة الصورة ووجود الاسم والسعر والكمية.':'لم نعثر على صفوف منتجات. استخدم قالب Excel العربي أو أضف عناوين الأعمدة المطلوبة.'},{status:422});
  const barcodes=[...new Set(result.rows.map((row)=>row.barcode).filter(Boolean))];
  const skus=[...new Set(result.rows.map((row)=>row.sku).filter(Boolean))];
  const existing=new Set<string>();
  try{
    const batchCount=Math.max(barcodes.length,skus.length);
    for(let offset=0;offset<batchCount;offset+=CODE_BATCH_SIZE){
      const barcodeBatch=barcodes.slice(offset,offset+CODE_BATCH_SIZE);
      const skuBatch=skus.slice(offset,offset+CODE_BATCH_SIZE);
      const [barcodeResult,skuResult]=await Promise.all([
        barcodeBatch.length?db.from('products').select('barcode').eq('vendor_id',vendor.id).in('barcode',barcodeBatch):Promise.resolve({data:[],error:null}),
        skuBatch.length?db.from('products').select('sku').eq('vendor_id',vendor.id).in('sku',skuBatch):Promise.resolve({data:[],error:null}),
      ]);
      if(barcodeResult.error)return Response.json({error:'تعذر التحقق من الباركودات الموجودة. أعد المحاولة.'},{status:503});
      if(skuResult.error)return Response.json({error:'تعذر التحقق من أكواد SKU الموجودة. أعد المحاولة.'},{status:503});
      barcodeResult.data?.forEach((row)=>{if(row.barcode)existing.add(`b:${row.barcode}`);});
      skuResult.data?.forEach((row)=>{if(row.sku)existing.add(`s:${row.sku}`);});
    }
  }catch(error){
    console.error('Merchant product code lookup failed',error);
    return Response.json({error:'تعذر التحقق من الأكواد الموجودة حالياً. أعد المحاولة.'},{status:503});
  }
  const inFile=new Set<string>();
  const rows=result.rows.map((row)=>{
    const codes=[row.barcode?`b:${row.barcode}`:'',row.sku?`s:${row.sku}`:''].filter(Boolean);
    const duplicate=codes.some((code)=>inFile.has(code));
    const existingProduct=codes.some((code)=>existing.has(code));
    codes.forEach((code)=>inFile.add(code));
    return {...row,duplicate,existing:existingProduct};
  });
  const {data:internalCategories}=await db.from('vendor_product_categories').select('id,name').eq('vendor_id',vendor.id).eq('is_active',true);
  const normalizeCategory=(value:string)=>value.normalize('NFKC').replace(/[ًٌٍَُِْـ]/g,'').replace(/[\s_-]+/g,' ').replace(/[^\p{L}\p{N} ]/gu,'').trim().toLocaleLowerCase();
  const categoryLabel=(value:unknown)=>{if(value&&typeof value==='object'){const localized=value as Record<string,unknown>;return String(localized.ar??localized.en??'');}return String(value??'');};
  const categoryNames=[...new Set(rows.map((row)=>row.category.trim()).filter(Boolean))];
  const categorySummary=categoryNames.map((name)=>{
    const key=normalizeCategory(name);
    const match=(internalCategories??[]).find((category)=>normalizeCategory(categoryLabel(category.name))===key);
    return {name,matchedCategoryId:match?.id??'',productCount:rows.filter((row)=>normalizeCategory(row.category)===key).length};
  });
  const availableCategories=(internalCategories??[]).map((category)=>({id:String(category.id),name:categoryLabel(category.name)}));
  return Response.json({fileName:file.name.slice(0,180),fileType:isPdf?'pdf':'excel',pageCount:result.pageCount,categorySummary,availableCategories,rows},{headers:{'Cache-Control':'no-store'}});
}
