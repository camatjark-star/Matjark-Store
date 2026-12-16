import { requireAdminPermission } from '@/lib/auth';
import { csvProducts, pdfProducts, xlsxProducts, type ExportProduct } from '@/lib/product-export';
import type { ProductInventoryRow } from '@/lib/inventory';

export const dynamic='force-dynamic';
function safeName(value:string){return value.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'store';}
export async function GET(request:Request){
  const {db}=await requireAdminPermission('catalog.manage','/admin/products');
  const params=new URL(request.url).searchParams;const format=params.get('format')??'csv';
  if(!['csv','xlsx','pdf'].includes(format))return Response.json({error:'صيغة التصدير غير مدعومة.'},{status:400});
  const vendorId=params.get('vendor_id');const all=params.get('all')==='true';
  if(!all&&(!vendorId||!/^[0-9a-f-]{36}$/i.test(vendorId)))return Response.json({error:'اختر متجراً محدداً أو فعّل تصدير المنصة.'},{status:400});
  let storeName='all-stores';let storeDisplayName='كل المتاجر';
  if(vendorId){const {data:vendor,error}=await db.from('vendors').select('id,business_name,slug').eq('id',vendorId).maybeSingle();if(error||!vendor)return Response.json({error:'المتجر غير موجود.'},{status:404});storeName=vendor.slug||safeName(vendor.business_name);storeDisplayName=vendor.business_name;}
  const selected=(params.get('ids')??'').split(',').filter((id)=>/^[0-9a-f-]{36}$/i.test(id));
  const category=params.get('category');const categoryId=category&&/^[0-9a-f-]{36}$/i.test(category)?category:null;
  const available=params.get('available');const availability=available==='true'||available==='false'?available:null;
  const stock=params.get('stock');
  const pageSize=1000;const rows:ExportProduct[]=[];
  for(let offset=0;;offset+=pageSize){
    let query=db.from('products').select('id,vendor_id,name,description,price,discount_price,sku,barcode,tax_rate,preparation_minutes,images,is_available,is_featured,specifications,category:categories(name),internal_category:vendor_product_categories(name),vendor:vendors(business_name)');
    if(vendorId)query=query.eq('vendor_id',vendorId);
    if(selected.length)query=query.in('id',selected);
    if(categoryId)query=query.or(`category_id.eq.${categoryId},vendor_product_category_id.eq.${categoryId}`);
    if(availability)query=query.eq('is_available',availability==='true');
    const {data,error}=await query.order('vendor_id').order('created_at',{ascending:false}).order('id').range(offset,offset+pageSize-1);
    if(error)return Response.json({error:'تعذر تجهيز الملف.'},{status:503});
    rows.push(...(data??[]).map((r)=>({...r,category:r.category??r.internal_category})));
    if(!data||data.length<pageSize)break;
  }
  const inventoryFilter=stock==='out'||stock==='low'||stock==='in'?stock:null;
  const {data:inventory,error:inventoryError}=rows.length?await db.rpc('get_authorized_product_inventory',{p_vendor_id:vendorId&&/^[0-9a-f-]{36}$/i.test(vendorId)?vendorId:null,p_product_ids:rows.map((row)=>String(row.id)),p_stock_filter:inventoryFilter}):{data:[],error:null};
  if(inventoryError)return Response.json({error:'تعذر تجهيز بيانات المخزون.'},{status:503});
  const inventoryById=new Map<string,number>(((inventory??[]) as ProductInventoryRow[]).map((row)=>[row.product_id,row.stock_quantity]));
  const filteredRows=rows.filter((row)=>!inventoryFilter||inventoryById.has(String(row.id))).map((row)=>({...row,stock_quantity:inventoryById.get(String(row.id))??0}));
  const date=new Date().toISOString().slice(0,10);const displayDate=new Date().toLocaleDateString('ar-EG');
  const title=`تقرير ${storeDisplayName} · ${filteredRows.length} منتج · ${displayDate}`;
  let body:BodyInit;let type:string;if(format==='xlsx'){body=await xlsxProducts(filteredRows,title);type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';}else if(format==='pdf'){body=await pdfProducts(filteredRows,title);type='application/pdf';}else{body=new TextEncoder().encode(csvProducts(filteredRows));type='text/csv; charset=utf-8';}
  return new Response(body,{headers:{'Content-Type':type,'Content-Disposition':`attachment; filename="products-${safeName(storeName)}-${date}.${format}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
