import { requireMerchant } from '@/lib/auth';
import { extractProductRowsFromPdf } from '@/lib/product-pdf-import';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const MAX_BYTES=10*1024*1024;
const MAX_PAGES=1000;
const CODE_BATCH_SIZE=500;
export async function POST(request:Request){
  const {db,vendor}=await requireMerchant('/merchant/products');
  let form:FormData;try{form=await request.formData();}catch{return Response.json({error:'تعذر قراءة الملف.'},{status:400});}
  const file=form.get('file');if(!(file instanceof File))return Response.json({error:'اختر ملف PDF.'},{status:400});
  if(file.size<10||file.size>MAX_BYTES)return Response.json({error:'حجم الملف يجب ألا يتجاوز 10 ميجابايت.'},{status:413});
  const bytes=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')return Response.json({error:'محتوى الملف لا يطابق PDF صالحاً.'},{status:415});
  try{
    const result=await extractProductRowsFromPdf(bytes);
    if(result.pageCount>MAX_PAGES)return Response.json({error:`الحد الأقصى ${MAX_PAGES} صفحة لكل ملف.`},{status:413});
    if(!result.rows.length)return Response.json({error:'لم نعثر على جدول نصي بعناوين واضحة. ملفات PDF الممسوحة تحتاج OCR غير المفعّل في هذه البيئة.'},{status:422});
    const barcodes=[...new Set(result.rows.map((row)=>row.barcode).filter(Boolean))];
    const skus=[...new Set(result.rows.map((row)=>row.sku).filter(Boolean))];
    const existing=new Set<string>();
    for(let offset=0;offset<barcodes.length;offset+=CODE_BATCH_SIZE){
      const {data,error}=await db.from('products').select('barcode').eq('vendor_id',vendor.id).in('barcode',barcodes.slice(offset,offset+CODE_BATCH_SIZE));
      if(error)return Response.json({error:'تعذر التحقق من الباركودات الموجودة. أعد المحاولة.'},{status:503});
      data?.forEach((row)=>{if(row.barcode)existing.add(`b:${row.barcode}`);});
    }
    for(let offset=0;offset<skus.length;offset+=CODE_BATCH_SIZE){
      const {data,error}=await db.from('products').select('sku').eq('vendor_id',vendor.id).in('sku',skus.slice(offset,offset+CODE_BATCH_SIZE));
      if(error)return Response.json({error:'تعذر التحقق من أكواد SKU الموجودة. أعد المحاولة.'},{status:503});
      data?.forEach((row)=>{if(row.sku)existing.add(`s:${row.sku}`);});
    }
    const inFile=new Set<string>();
    const rows=result.rows.map((r)=>{
      const codes=[r.barcode?`b:${r.barcode}`:'',r.sku?`s:${r.sku}`:''].filter(Boolean);
      const duplicate=codes.some((code)=>inFile.has(code));
      const existingProduct=codes.some((code)=>existing.has(code));
      codes.forEach((code)=>inFile.add(code));
      return {...r,duplicate,existing:existingProduct};
    });
    return Response.json({fileName:file.name.slice(0,180),pageCount:result.pageCount,rows},{headers:{'Cache-Control':'no-store'}});
  }catch{return Response.json({error:'تعذر تحليل ملف PDF. تحقق أن الملف غير مشفر أو تالف.'},{status:422});}
}
