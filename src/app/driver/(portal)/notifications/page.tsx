import { markAllNotificationsRead, markNotificationRead } from "@/app/actions";
import { requireDriver } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DriverNotificationsPage() {
  const { db, user } = await requireDriver("/driver/notifications");
  const { data, error } = await db.from("notifications").select("id,title,body,data,is_read,created_at").eq("user_id", user.id).eq("is_archived", false).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return <section><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-black">الإشعارات</h1>{data?.some((item) => !item.is_read) ? <form action={markAllNotificationsRead}><button className="min-h-10 rounded-xl border border-[var(--line)] px-3 text-sm font-bold">تحديد الكل كمقروء</button></form> : null}</div>{data?.length ? <ul className="mt-5 grid gap-3">{data.map((item) => { const title = typeof item.title === "string" ? item.title : item.title?.ar || item.title?.en || "إشعار"; const body = typeof item.body === "string" ? item.body : item.body?.ar || item.body?.en || ""; return <li key={item.id} className={`rounded-2xl border bg-white p-4 ${item.is_read ? "border-[var(--line)]" : "border-orange-200"}`}><div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">{title}</h2><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{body}</p><time className="mt-2 block text-xs text-[var(--muted)]">{new Date(item.created_at).toLocaleString("ar-EG")}</time></div>{!item.is_read ? <form action={markNotificationRead}><input type="hidden" name="notification_id" value={item.id}/><button className="min-h-9 rounded-lg px-2 text-xs font-bold text-[var(--brand-orange)]">مقروء</button></form> : null}</div></li>; })}</ul> : <p className="mt-4 rounded-xl bg-white p-5 text-sm text-[var(--muted)]">لا توجد إشعارات.</p>}</section>;
}
