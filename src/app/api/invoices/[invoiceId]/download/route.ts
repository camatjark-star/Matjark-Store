import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { archiveInvoice } from '@/lib/invoice-archive';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{invoiceId:string}>}){
  const {db}=await requireUser('/account/orders');const {invoiceId}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(invoiceId))return Response.json({error:'الفاتورة غير موجودة.'},{status:404});
  const {data:invoice,error}=await db.from('invoices').select('id,invoice_number,pdf_storage_path').eq('id',invoiceId).maybeSingle();
  if(error||!invoice)return Response.json({error:'الفاتورة غير موجودة أو غير متاحة لهذا الحساب.'},{status:404});
  let path=invoice.pdf_storage_path;
  if(!path){try{path=await archiveInvoice(invoice.id);}catch{return Response.json({error:'تعذر إنشاء نسخة PDF المؤرشفة.'},{status:503});}}
  if(typeof path!=='string'||!path.startsWith('invoices/')||path.includes('..'))return Response.json({error:'مسار الفاتورة غير صالح.'},{status:500});
  const safeNumber=String(invoice.invoice_number??invoice.id).replace(/[^a-zA-Z0-9_-]/g,'-');
  const {data:signed,error:signedError}=await db.storage.from('invoice-archives').createSignedUrl(path,60,{download:`invoice-${safeNumber}.pdf`});
  if(signedError||!signed?.signedUrl)return Response.json({error:'تعذر إنشاء رابط تنزيل مؤقت.'},{status:503});
  return NextResponse.redirect(signed.signedUrl,302);
}
