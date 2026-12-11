import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
export const dynamic="force-dynamic";
type InvoiceRow={id:string;order_id:string;invoice_number:string;total_amount:number;created_at:string;order:{order_number:string;vendor:{business_name:string}|{business_name:string}[]|null}|{order_number:string;vendor:{business_name:string}|{business_name:string}[]|null}[]|null};
type CustomerContact={order_id:string;customer_name:string|null;customer_email:string|null;customer_phone:string|null};
export default async function AdminInvoicesPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 const {db}=await requireAdminPermission("orders.manage","/admin/invoices");const {q=""}=await searchParams;const term=q.trim().replace(/[^\p{L}\p{N}-]/gu,"").slice(0,80);
 let query=db.from("invoices").select("id,order_id,invoice_number,total_amount,created_at,order:orders!inner(id,order_number,vendor:vendors(business_name))",{count:"exact"}).order("created_at",{ascending:false}).limit(100);
 if(term)query=query.ilike("invoice_number",`%${term}%`);
 const {data,error,count}=await query;
 const rows=(data||[]) as unknown as InvoiceRow[];
 const {data:customerContacts,error:contactError}=rows.length?await db.rpc("get_admin_order_customer_contacts",{p_order_ids:rows.map(row=>row.order_id)}):{data:[],error:null};
 if(contactError)throw contactError;
 const contactRows=(customerContacts??[]) as CustomerContact[];
 const contactsByOrderId=new Map<string,CustomerContact>(contactRows.map(contact=>[contact.order_id,contact]));
 return <><h1 className="text-2xl font-black">الفواتير</h1><p className="mt-2 text-sm text-[var(--muted)]">فهرس الفواتير المحفوظة للطلبات مع فتح النسخة القابلة للطباعة.</p><form className="mt-4 flex gap-2"><input name="q" defaultValue={q} maxLength={80} placeholder="رقم الفاتورة" className="min-w-0 flex-1 rounded-xl border p-3"/><button className="rounded-xl bg-[var(--ink)] px-4 font-bold text-white">بحث</button><span className="self-center text-xs text-[var(--muted)]">{count??0} فاتورة</span></form>{error?<p role="alert" className="mt-4 text-sm text-red-700">تعذر تحميل الفواتير.</p>:rows.length?<div className="mt-4 grid gap-2">{rows.map(row=>{const order=Array.isArray(row.order)?row.order[0]:row.order;const store=Array.isArray(order?.vendor)?order.vendor[0]:order?.vendor;const customer=contactsByOrderId.get(row.order_id);return <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><b>{row.invoice_number}</b><p className="mt-1 text-xs text-[var(--muted)]">{order?.order_number} · {store?.business_name||"المتجر"} · {new Date(row.created_at).toLocaleDateString("ar-EG")}{customer?.customer_phone?<> · هاتف العميل: <a href={`tel:${customer.customer_phone}`} dir="ltr" className="font-bold text-[var(--brand-orange)]">{customer.customer_phone}</a></>:null}</p></div><strong>{formatPrice(Number(row.total_amount))}</strong><Link href={`/admin/orders/${row.order_id}/invoice`} className="rounded-lg border px-3 py-2 text-sm font-bold">عرض الفاتورة</Link></article>})}</div>:<p className="mt-5 rounded-xl border border-dashed p-6 text-sm text-[var(--muted)]">لا توجد فواتير.</p>}</>;
}
