import { requireMerchant } from '@/lib/auth';
import { pdfProducts, xlsxProducts } from '@/lib/product-export';

export const dynamic='force-dynamic';

export async function GET(request:Request){
  const {vendor}=await requireMerchant('/merchant/products/import');
  const format=new URL(request.url).searchParams.get('format')||'xlsx';
  if(!['xlsx','pdf'].includes(format))return Response.json({error:'صيغة القالب غير مدعومة.'},{status:400});
  const title=`قالب استيراد المنتجات · ${vendor.business_name}`;
  const sample={
    name:{ar:'مثال: قهوة عربية',en:'Example: Arabic coffee'},
    description:{ar:'وصف مختصر للمنتج',en:'A short product description'},
    price:120,
    stock_quantity:10,
    sku:'SAMPLE-001',
    barcode:'',
    category:{ar:'اختر التصنيف بعد الرفع',en:'Choose a category after upload'},
    specifications:{brand:'مثال',unit:'عبوة',cost:80},
    is_available:true,
  };
  const body= format==='xlsx'?await xlsxProducts([sample],title):await pdfProducts([sample],title);
  const mime=format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/pdf';
  return new Response(body,{headers:{
    'Content-Type':mime,
    'Content-Disposition':`attachment; filename="matjark-product-import-template.${format}"`,
    'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff',
  }});
}
