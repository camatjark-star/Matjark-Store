import { requireDriver } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";

export const dynamic = "force-dynamic";

export default async function DriverEarningsPage() {
  const { db, user } = await requireDriver("/driver/earnings");
  const { data, error } = await db.from("driver_earnings").select("id,order_id,amount,currency,status,paid_at,created_at,order:orders(order_number)").eq("driver_id", user.id).order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  const total = (data ?? []).reduce((sum, entry) => sum + Number(entry.amount), 0);
  const paid = (data ?? []).filter((entry) => entry.status === "paid").reduce((sum, entry) => sum + Number(entry.amount), 0);
  return <section><h1 className="text-2xl font-black">مستحقاتي</h1><p className="mt-2 text-sm text-[var(--muted)]">تحدد الإدارة المستحق يدويًا لكل طلب مكتمل.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><Summary label="إجمالي المستحق المسجل" amount={total}/><Summary label="تم صرفه" amount={paid}/></div>{data?.length ? <div className="mt-5 grid gap-3">{data.map((entry) => { const order = Array.isArray(entry.order) ? entry.order[0] : entry.order; return <article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-white p-4"><div><b>طلب {order?.order_number || "—"}</b><p className="mt-1 text-xs text-[var(--muted)]">{entry.status === "paid" ? "تم الصرف" : "قيد الصرف"}{entry.paid_at ? ` · ${new Date(entry.paid_at).toLocaleDateString("ar-EG")}` : ""}</p></div><strong>{formatPrice(Number(entry.amount))}</strong></article>; })}</div> : <p className="mt-5 rounded-xl bg-white p-5 text-sm text-[var(--muted)]">لم تسجل الإدارة مستحقات بعد.</p>}</section>;
}

function Summary({ label, amount }: { label: string; amount: number }) { return <article className="rounded-2xl bg-white p-4"><p className="text-sm text-[var(--muted)]">{label}</p><p className="mt-2 text-xl font-black">{formatPrice(amount)}</p></article>; }
