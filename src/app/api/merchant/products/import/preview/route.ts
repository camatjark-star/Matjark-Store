import { requireMerchant } from '@/lib/auth';
import { extractProductRowsFromPdf } from '@/lib/product-pdf-import';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const MAX_BYTES=10*1024*1024;
const MAX_PAGES=1000;
const CODE_BATCH_SIZE=100;
export async function POST(request:Request){
  const {db,vendor}=await requireMerchant('/merchant/products');
  let form:FormData;try{form=await request.formData();}catch{return Response.json({error:'تعذر قراءة الملف.'},{status:400});}
  const file=form.get('file');if(!(file instanceof File))return Response.json({error:'اختر ملف PDF.'},{status:400});
  if(file.size<10||file.size>MAX_BYTES)return Response.json({error:'حجم الملف يجب ألا يتجاوز 10 ميجابايت.'},{status:413});
  const bytes=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')return Response.json({error:'محتوى الملف لا يطابق PDF صالحاً.'},{status:415});
  let result:Awaited<ReturnType<typeof extractProductRowsFromPdf>>;
  try{
    result=await extractProductRowsFromPdf(bytes);
  }catch(error){
    console.error('Merchant product PDF extraction failed',error);
    return Response.json({error:'تعذر استخراج بيانات PDF. تحقق أن الملف غير تالف وغير مشفر.'},{status:422});
  }
  if(result.pageCount>MAX_PAGES)return Response.json({error:`الحد الأقصى ${MAX_PAGES} صفحة لكل ملف.`},{status:413});
  if(!result.rows.length)return Response.json({error:'لم نعثر على جدول نصي بعناوين واضحة. ملفات PDF الممسوحة تحتاج OCR غير المفعّل في هذه البيئة.'},{status:422});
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
  return Response.json({fileName:file.name.slice(0,180),pageCount:result.pageCount,rows},{headers:{'Cache-Control':'no-store'}});
}
