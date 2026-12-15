import { requireUser, requireMerchant } from "@/lib/auth";
import { createSupportTicket } from "@/app/actions";
import { SupportReplyForm } from "@/components/support/support-reply-form";
import { SupportSubmitButton } from "@/components/support/support-submit-button";
import { statusLabel } from "@/lib/localization";
import { randomUUID } from "node:crypto";

export const dynamic="force-dynamic";
const statusAr=(s:string)=>({new:"جديدة",open:"مفتوحة",in_progress:"قيد المعالجة",waiting_customer:"بانتظار العميل",resolved:"تم الحل",closed:"مغلقة"} as Record<string,string>)[s]||statusLabel(s);
const categoryAr=(s:string)=>({orders:"الطلبات",products:"المنتجات",payments:"المدفوعات",settlements:"التسويات",shipping:"التوصيل",account:"الحساب",other:"أخرى"} as Record<string,string>)[s]||"أخرى";
export default async function AccountSupportPage({searchParams}:{searchParams:Promise<{created?:string;replied?:string;error?:string}>}){
 const {db,user}=await requireUser("/account/support"); const params=await searchParams;
 const {data:profile}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
 const merchant=profile?.role==="vendor"?await requireMerchant("/account/support"):null;
 const [{data:tickets,error},{data:orders}]=await Promise.all([
  db.from("support_tickets").select("id,ticket_number,subject,category,status,priority,created_at,support_messages(id,author_id,body,is_internal,attachment_path,created_at)").eq("requester_id",user.id).order("updated_at",{ascending:false}).limit(50),
  db.from("orders").select("id,order_number").eq(merchant?"vendor_id":"customer_id",merchant?.vendor.id||user.id).order("created_at",{ascending:false}).limit(50)
 ]);
 const attachmentPaths=[...new Set((tickets||[]).flatMap(t=>(t.support_messages||[]).map((m:{attachment_path:string|null})=>m.attachment_path).filter((path:string|null):path is string=>Boolean(path))))];
 const {data:signedAttachments}=attachmentPaths.length?await db.storage.from("support-attachments").createSignedUrls(attachmentPaths,300):{data:[]};
 const attachmentUrls=new Map((signedAttachments||[]).map(item=>[item.path,item.signedUrl]));
 return <section className="mx-auto max-w-4xl px-4 py-8"><h1 className="text-2xl font-black">الدعم والشكاوى</h1><p className="mt-2 text-sm text-[var(--muted)]">أرسل استفسارك وتابع الردود من هنا.</p>
 {params.created||params.replied?<p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ طلبك.</p>:null}{params.error?<p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حفظ الطلب. تحقق من البيانات وحاول مجدداً.</p>:null}
 <form action={createSupportTicket} className="mt-5 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2"><h2 className="font-extrabold sm:col-span-2">إنشاء تذكرة جديدة</h2><input type="hidden" name="idempotency_key" value={randomUUID()}/><input name="subject" required minLength={3} maxLength={160} placeholder="عنوان الطلب" className="rounded-xl border p-3 sm:col-span-2"/><select name="category" className="rounded-xl border p-3">{[["orders","الطلبات"],["products","المنتجات"],["payments","المدفوعات"],["settlements","التسويات"],["shipping","التوصيل"],["account","الحساب"],["other","أخرى"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><select name="order_id" defaultValue="" className="rounded-xl border p-3"><option value="">بدون طلب مرتبط</option>{(orders||[]).map(o=><option key={o.id} value={o.id}>{o.order_number}</option>)}</select><textarea name="message" required maxLength={5000} placeholder="اشرح المشكلة" className="min-h-28 rounded-xl border p-3 sm:col-span-2"/><SupportSubmitButton idleLabel="إرسال للدعم" pendingLabel="جارٍ إرسال الدعوى…"/></form>
 <h2 className="mt-8 text-lg font-black">تذاكري</h2>{error?<p role="alert" className="mt-3 text-sm text-red-700">تعذر تحميل التذاكر.</p>:tickets?.length?<div className="mt-3 grid gap-3">{tickets.map(t=><article key={t.id} className="rounded-2xl border p-4"><header className="flex flex-wrap justify-between gap-2"><div><b>{t.ticket_number} · {t.subject}</b><p className="mt-1 text-xs text-[var(--muted)]">{new Date(t.created_at).toLocaleString("ar-EG")} · {categoryAr(t.category)}</p></div><span className="text-sm font-bold">{statusAr(t.status)}</span></header><div className="mt-3 grid gap-2">{(t.support_messages||[]).filter((m:{is_internal:boolean})=>!m.is_internal).map((m:{id:string;author_id:string;body:string;attachment_path:string|null;created_at:string})=><div key={m.id} className="rounded-xl bg-[var(--surface)] p-3 text-sm"><span className="text-xs font-bold">{m.author_id===user.id?"أنت":"الدعم"}</span><p className="whitespace-pre-wrap">{m.body}</p>{m.attachment_path&&attachmentUrls.get(m.attachment_path)?<a className="mt-2 inline-block font-bold text-[var(--brand-orange)]" href={attachmentUrls.get(m.attachment_path)!} target="_blank" rel="noreferrer">تنزيل المرفق</a>:null}</div>)}</div>{!["resolved","closed"].includes(t.status)?<SupportReplyForm ticketId={t.id}/>:null}</article>)}</div>:<p className="mt-3 rounded-xl border border-dashed p-6 text-sm text-[var(--muted)]">لا توجد تذاكر سابقة.</p>}</section>;
}
