import Link from "next/link";
import Image from "next/image";
import { requireMerchant } from "@/lib/auth";
import { formatPrice, localized, productImage } from "@/lib/marketplace";
import { ProductPdfImport } from "@/components/merchant/product-pdf-import";
import { ProductExportControls } from "@/components/merchant/product-export-controls";
export const dynamic = "force-dynamic";
export default async function MerchantProductsPage() { const { db, vendor } = await requireMerchant(); const [{data,error},{data:cats},{data:history}] = await Promise.all([
  db.from("products").select("id,name,images,price,stock_quantity,is_available,created_at").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(100),
  db.from("vendor_product_categories").select("id,name").eq("vendor_id",vendor.id).eq("is_active",true).order("sort_order"),
  db.from("product_import_jobs").select("id,source_name,imported_count,skipped_count,updated_count,created_at").eq("vendor_id",vendor.id).order("created_at",{ascending:false}).limit(10),
]);
  const assignments=await db.from('vendor_categories').select('category_id').eq('vendor_id',vendor.id);const assigned=(assignments.data??[]).map(x=>x.category_id);const {data:platformCats}=assigned.length?await db.from('categories').select('id,name').in('id',assigned).eq('is_active',true):{data:[]};
  const categories=[...(cats??[]).map(c=>({...c,scope:'store' as const})),...(platformCats??[]).map(c=>({...c,scope:'platform' as const}))];
  return <><div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-black">المنتجات</h1><Link href="/merchant/products/new" className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إضافة منتج</Link></div><ProductPdfImport categories={categories} history={history??[]}/><ProductExportControls products={(data??[]).map(p=>({id:p.id,name:p.name}))} categories={categories}/>{error?<p role="status" className="mt-5 text-sm text-[var(--muted)]">تعذر تحميل المنتجات.</p>:data?.length?<div className="mt-5 grid gap-2">{data.map(p=>{const image=productImage(p.images);return <Link key={p.id} href={`/merchant/products/${p.id}/edit`} className="flex items-center gap-3 rounded-2xl border border-[var(--line)] p-3">{image?<Image src={image} alt="" width={58} height={58} className="h-14 w-14 rounded-xl object-cover"/>:<div className="h-14 w-14 rounded-xl bg-[var(--surface)]"/>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{localized(p.name)}</p><p className="mt-1 text-xs text-[var(--muted)]">{formatPrice(Number(p.price))} · المخزون {p.stock_quantity}</p></div><span className={`text-xs font-bold ${p.is_available?"text-[#688d2e]":"text-[var(--muted)]"}`}>{p.is_available?"منشور":"مخفي"}</span></Link>;})}</div>:<p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لم تضف منتجات بعد.</p>}</>; }


