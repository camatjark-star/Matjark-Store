import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { displayText } from "@/lib/localization";

export const dynamic = "force-dynamic";

const pageSize = 40;

export default async function AdminActivityLogsPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const { db } = await requireAdminPermission("activity.read");
  const params = await searchParams;
  const page = Math.max(1, Math.min(2500, Math.trunc(Number(params.page) || 1)));
  const q = (params.q || "").trim().replace(/[%,()*.:'"\\]/g, " ").slice(0, 80);
  let query = db.from("audit_logs").select("id,actor_id,action,entity_type,entity_id,metadata,created_at,actor:profiles!audit_logs_actor_id_fkey(full_name,email)", { count: "exact" }).order("created_at", { ascending: false });
  if (q) query = query.or(`action.ilike.%${q}%,entity_type.ilike.%${q}%`);
  const { data, error, count } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const href = (target: number) => `/admin/activity-logs?${new URLSearchParams({ ...(q ? { q } : {}), page: String(target) })}`;
  return <>
    <h1 className="text-2xl font-black">سجل النشاط الإداري</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">سجل تدقيقي مرتب من الأحدث، يعرض نوع الإجراء والحساب والكيان المرتبط به.</p>
    <form className="mt-4 flex gap-2 rounded-2xl border border-[var(--line)] p-3">
      <input name="q" defaultValue={q} maxLength={80} placeholder="بحث بنوع الإجراء أو الكيان" className="min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"/>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">بحث</button>
    </form>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل سجل النشاط.</p> : data?.length ? <div className="mt-4 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[48rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">الوقت</th><th className="p-3">المنفذ</th><th className="p-3">الإجراء</th><th className="p-3">الكيان</th><th className="p-3">التفاصيل</th></tr></thead><tbody>{data.map((item) => { const actor = Array.isArray(item.actor) ? item.actor[0] : item.actor; return <tr key={item.id} className="border-t border-[var(--line)] align-top"><td className="whitespace-nowrap p-3">{new Date(item.created_at).toLocaleString("ar-EG")}</td><td className="p-3">{displayText(actor?.full_name) || actor?.email || "النظام"}</td><td className="p-3 font-bold">{item.action}</td><td className="p-3">{item.entity_type}{item.entity_id ? <span className="mt-1 block font-mono text-xs text-[var(--muted)]">{item.entity_id}</span> : null}</td><td className="max-w-sm whitespace-pre-wrap break-words p-3 text-xs text-[var(--muted)]">{JSON.stringify(item.metadata ?? {})}</td></tr>; })}</tbody></table></div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد سجلات مطابقة.</p>}
    <div className="mt-5 flex items-center justify-between text-sm"><span>صفحة {page} من {pages} · {count ?? 0} سجل</span><div className="flex gap-2">{page > 1 ? <Link className="rounded-lg border px-3 py-2" href={href(page - 1)}>الأحدث</Link> : null}{page < pages ? <Link className="rounded-lg border px-3 py-2" href={href(page + 1)}>الأقدم</Link> : null}</div></div>
  </>;
}
