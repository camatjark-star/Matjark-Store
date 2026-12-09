import { requireAdminPermission } from "@/lib/auth";
import { sendAdminNotification } from "@/app/actions";
import { displayText, roleLabel } from "@/lib/localization";
export const dynamic = "force-dynamic";
const label = (value: unknown) => displayText(typeof value === "string" ? value : value && typeof value === "object" ? String((value as Record<string, unknown>).ar || (value as Record<string, unknown>).en || "") : "");

export default async function AdminNotificationsPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { db } = await requireAdminPermission("notifications.manage");
  const params = await searchParams;
  const [{ data: users }, { data: logs, error }] = await Promise.all([
    db.from("profiles").select("id,full_name,email,role").eq("is_active", true).order("created_at", { ascending: false }).limit(500),
    db.from("notifications").select("id,user_id,title,body,is_read,created_at,profile:profiles(full_name,email)").order("created_at", { ascending: false }).limit(100),
  ]);
  return <>
    <h1 className="text-2xl font-black">الإشعارات</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">يتم إنشاء الإشعارات في قاعدة البيانات مع سجل إرسال مرتبط.</p>
    {params.sent ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُرسل الإشعار إلى {params.sent} مستخدم.</p> : null}{params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">لم يُرسل الإشعار. تحقق من المستهدفين والبيانات.</p> : null}
    <form action={sendAdminNotification} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-bold">المستهدفون<select name="audience" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="customers">العملاء النشطون</option><option value="merchants">التجار النشطون</option><option value="staff">موظفو الإدارة والتوصيل النشطون</option><option value="all">كل المستخدمين النشطين</option><option value="user">مستخدم واحد</option></select></label>
      <label className="grid gap-1 text-sm font-bold">المستخدم (عند الإرسال لفرد)<select name="user_id" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="">اختر مستخدماً</option>{(users ?? []).map((user) => <option key={user.id} value={user.id}>{displayText(user.full_name) || user.email} · {roleLabel(user.role)}</option>)}</select></label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">العنوان<input name="title" required maxLength={120} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">نص الرسالة<textarea name="body" required maxLength={1000} rows={3} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white sm:col-span-2">إرسال</button>
    </form>
    <h2 className="mt-8 text-lg font-black">آخر الإشعارات</h2>
    {error ? <p role="alert" className="mt-3 text-sm text-red-700">تعذر جلب سجل الإشعارات.</p> : logs?.length ? <div className="mt-3 grid gap-2">{logs.map((entry) => { const recipient = Array.isArray(entry.profile) ? entry.profile[0] : entry.profile; return <article key={entry.id} className="rounded-xl border border-[var(--line)] p-3"><div className="flex flex-wrap justify-between gap-2"><b>{label(entry.title)}</b><span className="text-xs text-[var(--muted)]">{entry.is_read ? "مقروء" : "غير مقروء"}</span></div><p className="mt-1 text-sm">{label(entry.body)}</p><p className="mt-1 text-xs text-[var(--muted)]">{displayText(recipient?.full_name) || recipient?.email || entry.user_id} · {new Date(entry.created_at).toLocaleString("ar-EG")}</p></article>; })}</div> : <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-sm">لا توجد إشعارات بعد.</p>}
  </>;
}
