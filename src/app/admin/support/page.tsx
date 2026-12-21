import { requireAdminPermission } from "@/lib/auth";
import { SupportReplyForm } from "@/components/support/support-reply-form";
import { statusLabel } from "@/lib/localization";

export const dynamic="force-dynamic";

const statusAr=(s:string)=>({new:"جديدة",open:"مفتوحة",in_progress:"قيد المعالجة",waiting_customer:"بانتظار العميل",resolved:"تم الحل",closed:"مغلقة"} as Record<string,string>)[s]||statusLabel(s);
const priorityAr=(s:string)=>({low:"منخفضة",normal:"عادية",high:"مرتفعة",urgent:"عاجلة"} as Record<string,string>)[s]||"غير محددة";
const categoryAr=(s:string)=>({orders:"الطلبات",products:"المنتجات",payments:"المدفوعات",settlements:"التسويات",shipping:"التوصيل",account:"الحساب",other:"أخرى"} as Record<string,string>)[s]||"أخرى";
export default async function AdminSupportPage({searchParams}:{searchParams:Promise<{status?:string;saved?:string;error?:string}>}){
 const {db}=await requireAdminPermission("support.manage","/admin/support"); const params=await searchParams;
 const statuses=["new","open","in_progress","waiting_customer","resolved","closed"];
 const status=statuses.includes(params.status||"")?params.status!:(params.status==="all"?"all":"new");
  let q=db.from("support_tickets").select("id,ticket_number,requester_id,requester_role,vendor_id,order_id,subject,category,priority,status,assigned_to,created_at,support_messages(id,author_id,body,is_internal,attachment_path,created_at)").order("updated_at",{ascending:false}).limit(100);
 if(status!=="all")q=q.eq("status",status);
 const [{data,error},{data:assignees}]=await Promise.all([q,db.rpc("get_support_assignees")]);
 const attachmentPaths=[...new Set((data||[]).flatMap(t=>(t.support_messages||[]).map((m:{attachment_path:string|null})=>m.attachment_path).filter((path:string|null):path is string=>Boolean(path))))];
 const {data:signedAttachments}=attachmentPaths.length?await db.storage.from("support-attachments").createSignedUrls(attachmentPaths,300):{data:[]};
 const attachmentUrls=new Map((signedAttachments||[]).map(item=>[item.path,item.signedUrl]));
 return <><h1 className="text-2xl font-black">الدعم والشكاوى</h1><p className="mt-2 text-sm text-[var(--muted)]">تذاكر العملاء والتجار؛ الملاحظات الداخلية لا تظهر لمقدم الطلب.</p>
 {params.saved?<p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث التذكرة.</p>:null}{params.error?<p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حفظ رد الدعم أو الحالة.</p>:null}
 <form className="mt-4 flex gap-2"><select name="status" defaultValue={status} className="rounded-xl border px-3 py-2"><option value="all">كل الحالات</option>{statuses.map(s=><option key={s} value={s}>{statusAr(s)}</option>)}</select><button className="rounded-xl bg-[var(--ink)] px-4 py-2 text-sm font-bold text-white">تصفية</button></form>
 {error?<p role="alert" className="mt-4 text-sm text-red-700">تعذر تحميل التذاكر. تحقق من تطبيق ترحيل الدعم والصلاحية.</p>:data?.length?<div className="mt-4 grid gap-4">{data.map(t=><article key={t.id} className="rounded-2xl border border-[var(--line)] p-4"><header className="flex flex-wrap justify-between gap-2"><div><p className="font-extrabold">{t.ticket_number} · {t.subject}</p><p className="mt-1 text-xs text-[var(--muted)]">{t.requester_role==="vendor"?"تاجر":"عميل"} · {categoryAr(t.category)} · {new Date(t.created_at).toLocaleString("ar-EG")}</p></div><span className="text-sm font-bold">{statusAr(t.status)} · {priorityAr(t.priority)}</span></header><div className="mt-3 grid gap-2">{(t.support_messages||[]).sort((a:{created_at:string},b:{created_at:string})=>a.created_at.localeCompare(b.created_at)).map((m:{id:string;body:string;is_internal:boolean;author_id:string;attachment_path:string|null;created_at:string})=><p key={m.id} className={`rounded-xl p-3 text-sm ${m.is_internal?"bg-amber-50":"bg-[var(--surface)]"}`}><span className="text-xs font-bold">{m.is_internal?"ملاحظة داخلية":m.author_id===t.requester_id?"مقدم الطلب":"الدعم"}</span><br/>{m.body}{m.attachment_path&&attachmentUrls.get(m.attachment_path)?<a className="mt-2 block font-bold text-[var(--brand-orange)]" href={attachmentUrls.get(m.attachment_path)!} target="_blank" rel="noreferrer">تنزيل المرفق</a>:null}</p>)}</div><SupportReplyForm ticketId={t.id} allowInternal statusOptions={statuses.map((value)=>({value,label:statusAr(value)}))} priorityOptions={["low","normal","high","urgent"].map((value)=>({value,label:priorityAr(value)}))} assignees={assignees||[]} currentStatus={t.status} currentPriority={t.priority} currentAssignee={t.assigned_to}/></article>)}</div>:<p className="mt-5 rounded-xl border border-dashed p-8 text-center text-sm text-[var(--muted)]">لا توجد تذاكر في هذه الحالة.</p>}</>;
}
