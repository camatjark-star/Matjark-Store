import { requireMerchant } from '@/lib/auth';
import { createHash } from 'node:crypto';
import { getDefaultProductPrice, parseProductPriceOptions } from '@/lib/product-price-options';

export const dynamic='force-dynamic';
function hasForeignOrigin(request:Request){const origin=request.headers.get('origin');if(!origin)return false;try{return new URL(origin).origin!==new URL(request.url).origin;}catch{return true;}}
export async function POST(request:Request){
  if(hasForeignOrigin(request))return Response.json({error:'الطلب غير صالح.'},{status:403});
  const {db,vendor}=await requireMerchant('/merchant/products/import');
  let body:unknown;try{body=await request.json();}catch{return Response.json({error:'بيانات المراجعة غير صالحة.'},{status:400});}
  if(!body||typeof body!=='object')return Response.json({error:'بيانات المراجعة غير صالحة.'},{status:400});
  const value=body as Record<string,unknown>;const mode=value.mode;
  if(value.vendorId!==vendor.id)return Response.json({error:'المتجر المحدد غير متاح لحسابك.'},{status:403});
  if(!Array.isArray(value.rows)||value.rows.length<1||!['skip','update'].includes(String(mode)))return Response.json({error:'اختر منتجات صالحة وطريقة معالجة التكرار.'},{status:400});
  const sourceName=typeof value.fileName==='string'?value.fileName.slice(0,180):'';
  if(!/\.(pdf|xlsx|xlsm|xls)$/i.test(sourceName))return Response.json({error:'اسم ملف الاستيراد غير صالح.'},{status:400});
  const rows=value.rows.map((raw)=>{
    if(!raw||typeof raw!=='object')return null;const r=raw as Record<string,unknown>;
    const str=(key:string,max:number)=>typeof r[key]==='string'?String(r[key]).trim().slice(0,max):'';
    return {
      name:str('name',160),price:str('price',20),stock_quantity:str('stock_quantity',10),
      barcode:str('barcode',80),sku:str('sku',80),description:str('description',4000),
      category_id:str('category_id',36),vendor_category_id:str('vendor_category_id',36),
      category_name:str('category_name',160),brand:str('brand',120),unit:str('unit',80),cost:str('cost',20),
      price_options:Array.isArray(r.price_options)?parseProductPriceOptions(r.price_options)?.map(({name,price,is_available,is_default,sort_order})=>({name,price,is_available,is_default,sort_order})):[],
      specifications_json:str('specifications_json',10000),is_available:str('is_available',10),is_featured:str('is_featured',10),
      stock_quantity_missing:r.stock_quantity_missing===true,
    };
  });
  if(rows.some((r)=>!r||!r.name||!/^(\d{1,10})(\.\d{1,2})?$/.test(r.price)||Number(r.price)<=0||!/^[A-Za-z0-9._-]{0,80}$/.test(r.barcode)||!/^[A-Za-z0-9._-]{0,80}$/.test(r.sku)||!r.category_name||!r.price_options||Boolean(r.price_options.length&&Number(getDefaultProductPrice(r.price_options))!==Number(r.price))))return Response.json({error:'توجد حقول غير صالحة: اسم المنتج والسعر والقسم وخيارات السعر مطلوبة بشكل صحيح.'},{status:422});
  const batchLabel=Number.isInteger(value.batchNumber)&&Number.isInteger(value.batchCount)?` (${value.batchNumber}/${value.batchCount})`:'';
  const idempotencyKey=createHash('sha256').update(JSON.stringify({vendorId:vendor.id,fileName:sourceName,batchNumber:value.batchNumber,batchCount:value.batchCount,mode,rows})).digest('hex');
  const {data,error}=await db.rpc('import_product_catalog',{
    p_vendor_id:vendor.id,p_rows:rows,p_mode:mode,p_source_name:`${sourceName}${batchLabel}`,p_idempotency_key:idempotencyKey,
  });
  if(error)return Response.json({
    error:error.code==='23505'?'duplicate_conflict':'insert_failed',
    detail:error.message,
    code:error.code,
  },{status:422});
  const result=Array.isArray(data)?data[0]:data;
  return Response.json({ok:true,...result,imported_count:Number(result?.imported_count??0),updated_count:Number(result?.updated_count??0),skipped_count:Number(result?.skipped_count??0),category_count:Number(result?.category_count??0)},{headers:{'Cache-Control':'no-store'}});
}
