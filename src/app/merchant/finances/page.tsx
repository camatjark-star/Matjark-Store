import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { statusLabel } from "@/lib/localization";
export const dynamic="force-dynamic";
export default async function MerchantFinancesPage(){
 const {db,vendor}=await requireMerchant();
 const [{data:stats,error:statsError},{data:ledger,error:ledgerError},{data:settlements,error:settlementError}]=await Promise.all([
  db.rpc("get_merchant_finance_summary",{p_vendor_id:vendor.id}),
  db.from("merchant_ledger_entries").select("id,entry_type,gross_amount,commission_amount,fee_amount,net_amount,currency,reference,created_at").eq("vendor_id",vendor.id).order("created_at",{ascending:false}).limit(20),
  db.from("merchant_settlements").select("amount,status,created_at,confirmed_at,transfer_reference").eq("vendor_id",vendor.id).order("created_at",{ascending:false}).limit(50)
 ]);
 const summary=(Array.isArray(stats)?stats[0]:stats) as {gross_sales?:number;commission_total?:number;fees_total?:number;paid_out?:number;reserved?:number;balance?:number;available?:number}|null;
 return <><h1 className="text-2xl font-black">الحسابات المالية</h1><p className="mt-2 text-sm text-[var(--muted)]">المستحقات تنشأ عند تسليم الطلب، وفق العمولة المسجلة وقتها. التسوية البنكية ينفذها مالك المنصة خارج النظام ثم يسجل مرجعها.</p>
 {statsError||ledgerError||settlementError?<p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل السجل المالي. تحقق من تطبيق migration 0053.</p>:<div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Card label="مبيعات مسلّمة" value={formatPrice(Number(summary?.gross_sales||0))}/><Card label="إجمالي العمولة" value={formatPrice(Number(summary?.commission_total||0))}/><Card label="الرصيد الدفتري" value={formatPrice(Number(summary?.balance||0))}/><Card label="تسويات مدفوعة" value={formatPrice(Number(summary?.paid_out||0))}/><Card label="مبالغ محجوزة" value={formatPrice(Number(summary?.reserved||0))}/><Card label="متاح للتسوية" value={formatPrice(Number(summary?.available||0))}/></div>}
 <div className="mt-7 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-black">أحدث الحركات</h2><Link href="/merchant/transactions" className="text-sm font-bold text-[var(--brand-orange)]">كل المعاملات</Link></div>{ledger?.length?<div className="mt-3 grid gap-2">{ledger.map(row=><article key={row.id} className="flex flex-wrap justify-between gap-2 rounded-xl border p-3 text-sm"><div><b>{entryName(row.entry_type)}</b><p className="mt-1 text-xs text-[var(--muted)]">{row.reference||"—"} · {new Date(row.created_at).toLocaleString("ar-EG")}</p></div><div className="text-left"><b>{formatPrice(Number(row.net_amount))}</b><p className="text-xs text-[var(--muted)]">عمولة {formatPrice(Number(row.commission_amount))}</p></div></article>)}</div>:<p className="mt-3 rounded-xl border border-dashed p-6 text-sm text-[var(--muted)]">لا توجد حركات مالية بعد.</p>}
 <h2 className="mt-7 text-lg font-black">التسويات</h2>{settlements?.length?<div className="mt-3 grid gap-2">{settlements.map((s,i)=><div key={`${s.created_at}-${i}`} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm"><span>{statusLabel(s.status)} · {s.transfer_reference||"بانتظار التحويل"}</span><b>{formatPrice(Number(s.amount))}</b></div>)}</div>:<p className="mt-2 text-sm text-[var(--muted)]">لا توجد تسويات مسجلة.</p>}</>;
}
function Card({label,value}:{label:string;value:string}){return <article className="rounded-2xl border p-4"><p className="text-sm text-[var(--muted)]">{label}</p><b className="mt-2 block text-xl">{value}</b></article>}
function entryName(type:string){return ({order_accrual:"مستحق طلب",commission:"عمولة",adjustment:"تعديل موثق",reversal:"عكس قيد",payout:"دفعة تسوية"} as Record<string,string>)[type]||type}
