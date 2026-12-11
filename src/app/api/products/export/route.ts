import { requireMerchant } from '@/lib/auth';
import { csvProducts, pdfProducts, xlsxProducts } from '@/lib/product-export';

export const dynamic='force-dynamic';

export async function GET(request:Request){
  const {db,vendor}=await requireMerchant('/merchant/products');
  const params=new URL(request.url).searchParams;
  const format=params.get('format')??'csv';
  if(!['csv','xlsx','pdf'].includes(format))return Response.json({error:'صيغة التصدير غير مدعومة.'},{status:400});
  const selected=(params.get('ids')??'').split(',').filter((id)=>/^[0-9a-f-]{36}$/i.test(id));
  const category=params.get('category');
  const categoryId=category&&/^[0-9a-f-]{36}$/i.test(category)?category:null;
  const available=params.get('available');
  const availability=available==='true'||available==='false'?available:null;
  const stock=params.get('stock');
  const buildQuery=()=>{
    let query=db.from('products').select('id,name,description,price,discount_price,stock_quantity,sku,barcode,tax_rate,preparation_minutes,images,is_available,is_featured,specifications,category:categories(name),internal_category:vendor_product_categories(name)').eq('vendor_id',vendor.id);
    if(selected.length)query=query.in('id',selected);
    if(categoryId)query=query.or(`category_id.eq.${categoryId},vendor_product_category_id.eq.${categoryId}`);
    if(availability)query=query.eq('is_available',availability);
    if(stock==='out')query=query.eq('stock_quantity',0);
    else if(stock==='low')query=query.gt('stock_quantity',0).lte('stock_quantity',5);
    else if(stock==='in')query=query.gt('stock_quantity',0);
    return query;
  };
  const pageSize=1000;
  const rowsFromDatabase:NonNullable<Awaited<ReturnType<typeof buildQuery>>['data']>=[];
  for(let offset=0;;offset+=pageSize){
    const {data,error}=await buildQuery().order('created_at',{ascending:false}).order('id').range(offset,offset+pageSize-1);
    if(error)return Response.json({error:'تعذر تجهيز الملف.'},{status:503});
    rowsFromDatabase.push(...(data??[]));
    if(!data||data.length<pageSize)break;
  }
  const rows=rowsFromDatabase.map((row)=>({...row,category:row.category??row.internal_category}));
  const date=new Date().toISOString().slice(0,10);
  const safeSlug=vendor.slug?.replace(/[^a-zA-Z0-9_-]/g,'-')||'store';
  const filename=`products-${safeSlug}-${date}.${format}`;
  const title=`تقرير ${vendor.business_name} · ${rows.length} منتج · ${new Date().toLocaleDateString('ar-EG')}`;
  let body:BodyInit;
  let type:string;
  if(format==='xlsx'){
    body=await xlsxProducts(rows,title);
    type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }else if(format==='pdf'){
    body=await pdfProducts(rows,title);
    type='application/pdf';
  }else{
    body=new TextEncoder().encode(csvProducts(rows));
    type='text/csv; charset=utf-8';
  }
  return new Response(body,{headers:{
    'Content-Type':type,
    'Content-Disposition':`attachment; filename="${filename}"`,
    'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff',
  }});
}
