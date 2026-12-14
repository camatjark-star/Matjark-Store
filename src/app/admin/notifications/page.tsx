import { requireAdminPermission } from "@/lib/auth";
import { sendAdminNotification } from "@/app/actions";
import { displayText, roleLabel } from "@/lib/localization";
import { NotificationPreferencesForm } from "@/components/notifications/notification-preferences-form";
import { NotificationCampaignForm } from "@/components/notifications/notification-campaign-form";

export const dynamic = "force-dynamic";
const label = (value: unknown) => displayText(typeof value === "string" ? value : value && typeof value === "object" ? String((value as Record<string, unknown>).ar || (value as Record<string, unknown>).en || "") : "");

export default async function AdminNotificationsPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; status?: string }> }) {
  const { db, user } = await requireAdminPermission("notifications.manage");
  const params = await searchParams;
  const [{ data: users }, { data: logs, error }, { data: profile }, { data: preferences }, { data: staffPermissions }, { data: campaigns }, { data: eligibleCount }] = await Promise.all([
    db.from("profiles").select("id,full_name,email,role").eq("is_active", true).order("created_at", { ascending: false }).limit(500),
    db.from("notifications").select("id,user_id,title,body,is_read,created_at,required_permission,profile:profiles(full_name,email)")
      .or(`user_id.eq.${user.id},required_permission.not.is.null`).order("created_at", { ascending: false }).limit(100),
    db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    db.from("notification_preferences").select("category,push_enabled,marketing_consent").eq("user_id", user.id),
    db.rpc("get_my_staff_permissions"),
    db.from("notification_campaigns").select("id,title,body,href,image_url,starts_at,ends_at,status,recipient_count,created_at,sent_at").order("created_at", { ascending: false }).limit(25),
    db.rpc("preview_notification_campaign_recipients"),
  ]);
  const campaignIds = (campaigns ?? []).map((campaign) => campaign.id);
  const summariesResult = campaignIds.length
    ? await db.rpc("get_notification_campaign_delivery_summaries", { p_campaign_ids: campaignIds })
    : { data: [] };
  type DeliverySummary = { campaign_id: string; push_delivered: number; push_pending: number; push_failed: number; push_skipped: number };
  const deliverySummaries = (summariesResult.data ?? []) as DeliverySummary[];
  const summaryByCampaign = new Map(deliverySummaries.map((summary) => [summary.campaign_id, summary]));
  const campaignStats = (campaigns ?? []).map((campaign) => ({ campaign, summary: summaryByCampaign.get(campaign.id) }));
  const statusText = params.status === "scheduled" ? "تمت جدولة الحملة وسيتم إرسالها عند موعد البدء." : params.sent ? `تم تسجيل الحملة وإرسالها إلى ${params.sent} عميل موافق.` : null;

  return <>
    <h1 className="text-2xl font-black">إدارة الإشعارات</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">العروض التسويقية تصل إلى العملاء النشطين الموافقين عليها فقط. الإشعارات الفردية مخصصة للتنبيهات المهمة.</p>
    {statusText ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">{statusText}</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حفظ الإشعار. راجع الحقول والموعد والموافقة التسويقية.</p> : null}
    {profile?.role ? <NotificationPreferencesForm role={profile.role} values={preferences ?? []} allowedCategories={profile.role === "admin" ? (Array.isArray(staffPermissions) ? staffPermissions : []) : undefined} /> : null}

    <NotificationCampaignForm eligibleCount={Number(eligibleCount) || 0} />

    <form action={sendAdminNotification} className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2">
      <h2 className="text-lg font-black sm:col-span-2">إشعار مهم لمستخدم محدد</h2>
      <input type="hidden" name="audience" value="user" />
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">المستخدم
        <select name="user_id" required className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal">
          <option value="">اختر مستخدماً</option>
          {(users ?? []).map((recipient) => <option key={recipient.id} value={recipient.id}>{displayText(recipient.full_name) || recipient.email} · {roleLabel(recipient.role)}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">العنوان
        <input name="title" required maxLength={120} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
      </label>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">الرسالة
        <textarea name="body" required maxLength={1000} rows={2} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal" />
      </label>
      <button className="rounded-xl border px-4 py-3 text-sm font-bold sm:col-span-2">إرسال تنبيه مهم</button>
    </form>

    <h2 className="mt-8 text-lg font-black">الحملات ونتائج Push</h2>
    {campaignStats.length ? <div className="mt-3 grid gap-3">{campaignStats.map(({ campaign, summary }) => <article key={campaign.id} className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap justify-between gap-2"><b>{campaign.title}</b><span className="text-xs text-[var(--muted)]">{campaign.status === "sent" ? "مرسلة" : campaign.status === "expired" ? "منتهية" : "مجدولة"}</span></div>
      <p className="mt-1 text-sm">{campaign.body}</p>
      <p className="mt-2 text-xs text-[var(--muted)]">مستلمو صندوق الوارد: {campaign.recipient_count} · Push قُبل للتسليم: {summary?.push_delivered ?? 0} · قيد المحاولة: {summary?.push_pending ?? 0} · فشل نهائي: {summary?.push_failed ?? 0} · بلا جهاز مسجل: {summary?.push_skipped ?? 0}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{new Date(campaign.starts_at).toLocaleString("ar-EG")} – {new Date(campaign.ends_at).toLocaleString("ar-EG")}</p>
    </article>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد حملات بعد.</p>}

    <h2 className="mt-8 text-lg font-black">إشعاراتك حسب الصلاحيات</h2>
    {error ? <p role="alert" className="mt-3 text-sm text-red-700">تعذر تحميل سجل الإشعارات.</p> : logs?.length ? <div className="mt-3 grid gap-2">{logs.map((entry) => {
      const recipient = Array.isArray(entry.profile) ? entry.profile[0] : entry.profile;
      return <article key={entry.id} className="rounded-xl border border-[var(--line)] p-3">
        <div className="flex flex-wrap justify-between gap-2"><b>{label(entry.title)}</b><span className="text-xs text-[var(--muted)]">{entry.is_read ? "مقروء" : "غير مقروء"}</span></div>
        <p className="mt-1 text-sm">{label(entry.body)}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">{displayText(recipient?.full_name) || recipient?.email || entry.user_id} · {entry.required_permission || "إشعارك"} · {new Date(entry.created_at).toLocaleString("ar-EG")}</p>
      </article>;
    })}</div> : <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-sm">لا توجد إشعارات ضمن صلاحياتك.</p>}
  </>;
}
