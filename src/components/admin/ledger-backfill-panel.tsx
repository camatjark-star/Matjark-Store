import { commitMerchantLedgerBackfill, previewMerchantLedgerBackfill } from "@/app/actions";
import { formatPrice } from "@/lib/marketplace";
import { localized } from "@/lib/marketplace";

type Vendor = { id: string; business_name: string | Record<string,string> };
type Preview = { id:string;status:string;eligible_count:number;skipped_count:number;posted_count:number;gross_total:number;commission_total:number;net_total:number;fallback_rate:number|null } | null;
type Candidate = { order_id:string;gross_amount:number;commission_amount:number;net_amount:number;commission_rate:number;effective_at:string;order:{order_number:string}|{order_number:string}[]|null;vendor:{business_name:string|Record<string,string>}|{business_name:string|Record<string,string>}[]|null };

export function LedgerBackfillPanel({ vendors, run, candidates, backfilled, error }: { vendors:Vendor[];run:Preview;candidates:Candidate[];backfilled?:string;error?:string }) {
  return <section className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4">
    <h2 className="font-extrabold">Safe historical ledger backfill</h2>
    <p className="mt-1 text-sm">Preview first. Each preview stages at most 100 delivered orders without an accrual. Orders without a dated commission rule are skipped unless you enter an explicit fallback percentage; run another preview after posting to continue.</p>
    <form action={previewMerchantLedgerBackfill} className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">Merchant (optional)<select name="vendor_id" defaultValue="" className="rounded-xl border p-3"><option value="">All merchants</option>{vendors.map(v=><option key={v.id} value={v.id}>{localized(v.business_name)}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Fallback commission % (optional)<input name="fallback_rate" type="number" min="0" max="100" step="0.0001" className="rounded-xl border p-3"/></label>
      <button className="self-end rounded-xl bg-[var(--ink)] px-4 py-3 font-bold text-white">Build preview</button>
    </form>
    {backfilled?<p role="status" className="mt-3 rounded-xl bg-white p-3 text-sm">Backfill posted and reconciled.</p>:null}
    {error?.startsWith("backfill")?<p role="alert" className="mt-3 text-sm text-red-700">Backfill could not be prepared or committed.</p>:null}
    {run?<div className="mt-4 rounded-xl bg-white p-4">
      <h3 className="font-bold">Preview {run.id} · {run.status}</h3>
      <p className="mt-2 text-sm">Staged {run.eligible_count} · Not staged (missing rule or over 100) {run.skipped_count} · Gross {formatPrice(Number(run.gross_total))} · Commission {formatPrice(Number(run.commission_total))} · Net {formatPrice(Number(run.net_total))}</p>
      {run.status==="preview"?<form action={commitMerchantLedgerBackfill} className="mt-3"><input type="hidden" name="run_id" value={run.id}/><button className="rounded-xl border border-red-300 bg-red-50 px-4 py-2 font-bold text-red-900">Post this preview to the merchant ledger</button></form>:null}
      <div className="mt-3 max-h-72 overflow-auto">{candidates.map(row=>{const order=Array.isArray(row.order)?row.order[0]:row.order;const vendor=Array.isArray(row.vendor)?row.vendor[0]:row.vendor;return <p key={row.order_id} className="border-b py-2 text-xs">{localized(vendor?.business_name||"Merchant")} · {order?.order_number} · {new Date(row.effective_at).toLocaleDateString("en-GB")} · {formatPrice(Number(row.net_amount))} @ {row.commission_rate}%</p>})}</div>
    </div>:null}
  </section>;
}
