import { commitMerchantLedgerBackfill, previewMerchantLedgerBackfill } from "@/app/actions";
import { formatPrice } from "@/lib/marketplace";
import { localized } from "@/lib/marketplace";

type Vendor = { id: string; business_name: string | Record<string,string> };
type Preview = { id:string;status:string;eligible_count:number;skipped_count:number;posted_count:number;gross_total:number;commission_total:number;net_total:number;fallback_rate:number|null } | null;
type Candidate = { order_id:string;gross_amount:number;commission_amount:number;net_amount:number;commission_rate:number;effective_at:string;order:{order_number:string}|{order_number:string}[]|null;vendor:{business_name:string|Record<string,string>}|{business_name:string|Record<string,string>}[]|null };

export function LedgerBackfillPanel({ vendors, run, candidates, backfilled, error }: { vendors:Vendor[];run:Preview;candidates:Candidate[];backfilled?:string;error?:string }) {
  return <section className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4">
    <h2 className="font-extrabold">ترحيل آمن للقيود المالية السابقة</h2>
    <p className="mt-1 text-sm">أنشئ معاينة أولاً. تعرض كل معاينة حتى 100 طلب تم تسليمه دون قيد استحقاق. تُستثنى الطلبات التي لا تملك قاعدة عمولة مؤرخة، إلا عند إدخال نسبة بديلة صريحة. بعد الترحيل، أنشئ معاينة أخرى للمتابعة.</p>
    <form action={previewMerchantLedgerBackfill} className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">التاجر (اختياري)<select name="vendor_id" defaultValue="" className="rounded-xl border p-3"><option value="">جميع التجار</option>{vendors.map(v=><option key={v.id} value={v.id}>{localized(v.business_name)}</option>)}</select></label>
      <label className="grid gap-1 text-sm">نسبة العمولة البديلة (اختيارية)<input name="fallback_rate" type="number" min="0" max="100" step="0.0001" className="rounded-xl border p-3"/></label>
      <button className="self-end rounded-xl bg-[var(--ink)] px-4 py-3 font-bold text-white">إنشاء معاينة</button>
    </form>
    {backfilled?<p role="status" className="mt-3 rounded-xl bg-white p-3 text-sm">تم ترحيل القيود ومطابقتها.</p>:null}
    {error?.startsWith("backfill")?<p role="alert" className="mt-3 text-sm text-red-700">تعذر تجهيز الترحيل أو اعتماده.</p>:null}
    {run?<div className="mt-4 rounded-xl bg-white p-4">
      <h3 className="font-bold">المعاينة {run.id} · {run.status==="preview"?"معاينة":"تم الترحيل"}</h3>
      <p className="mt-2 text-sm">المجهزة {run.eligible_count} · المستثناة (لغياب القاعدة أو تجاوز 100) {run.skipped_count} · الإجمالي {formatPrice(Number(run.gross_total))} · العمولة {formatPrice(Number(run.commission_total))} · الصافي {formatPrice(Number(run.net_total))}</p>
      {run.status==="preview"?<form action={commitMerchantLedgerBackfill} className="mt-3"><input type="hidden" name="run_id" value={run.id}/><button className="rounded-xl border border-red-300 bg-red-50 px-4 py-2 font-bold text-red-900">ترحيل هذه المعاينة إلى حساب التاجر</button></form>:null}
      <div className="mt-3 max-h-72 overflow-auto">{candidates.map(row=>{const order=Array.isArray(row.order)?row.order[0]:row.order;const vendor=Array.isArray(row.vendor)?row.vendor[0]:row.vendor;return <p key={row.order_id} className="border-b py-2 text-xs">{localized(vendor?.business_name||"تاجر")} · {order?.order_number} · {new Date(row.effective_at).toLocaleDateString("ar-EG")} · {formatPrice(Number(row.net_amount))} · عمولة {row.commission_rate}%</p>})}</div>
    </div>:null}
  </section>;
}
