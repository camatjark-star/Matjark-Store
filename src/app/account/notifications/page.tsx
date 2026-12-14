import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Archive, CheckCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { localized } from "@/lib/marketplace";
import { archiveNotification, markAllNotificationsRead, markNotificationRead } from "@/app/actions";
import { PushSubscriptionToggle } from "@/components/notifications/push-subscription-toggle";
import { NotificationPreferencesForm } from "@/components/notifications/notification-preferences-form";

export const metadata: Metadata = { title: "الإشعارات", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { db, user } = await requireUser();
  const [{ data, error }, { data: profile }, { data: preferences }, { data: staffPermissions }] = await Promise.all([
    db.from("notifications").select("id,title,body,data,is_read,created_at,category")
    .eq("user_id", user.id).eq("is_archived", false).order("created_at", { ascending: false }).limit(100),
    db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    db.from("notification_preferences").select("category,push_enabled,marketing_consent").eq("user_id", user.id),
    db.rpc("get_my_staff_permissions"),
  ]);
  const unread = (data ?? []).some((notification) => !notification.is_read);

  return <section className="mx-auto max-w-3xl px-4 py-8">
    <PushSubscriptionToggle />
    {profile?.role ? <NotificationPreferencesForm role={profile.role} values={preferences ?? []} allowedCategories={profile.role === "admin" ? (Array.isArray(staffPermissions) ? staffPermissions : []) : undefined} /> : null}
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-black">الإشعارات</h1>
      {unread ? <form action={markAllNotificationsRead}><button className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold"><CheckCheck size={17} />تحديد الكل كمقروء</button></form> : null}
    </div>
    {error ? <p className="mt-5 text-sm text-[var(--muted)]">تعذر تحميل الإشعارات حالياً.</p> : data?.length ? <div className="mt-5 grid gap-2">
      {data.map((notification) => {
        const notificationData = notification.data && typeof notification.data === "object" ? notification.data as Record<string, unknown> : {};
        const href = typeof notificationData.href === "string" && notificationData.href.startsWith("/") && !notificationData.href.startsWith("//")
          ? notificationData.href
          : notificationData.application_id ? "/admin/merchant-requests" : "/account/orders";
        return <article key={notification.id} className={`rounded-2xl border p-4 ${notification.is_read ? "border-[var(--line)]" : "border-[#dce9c2] bg-[#f7faef]"}`}>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-extrabold">{localized(notification.title)}</h2><span className="rounded-full bg-[var(--surface)] px-2 py-1 text-[10px] text-[var(--muted)]">{notification.category === "marketing_offers" ? "عرض" : notification.category === "order_updates" || notification.category === "merchant_orders" ? "طلب" : notification.category === "payment_updates" || notification.category === "finance" ? "دفع ومالية" : notification.category === "support_updates" || notification.category === "admin_support" ? "دعم" : notification.category === "admin_used_market" || notification.category === "used_market_updates" ? "سوق المستعمل" : notification.category === "important" ? "مهم" : "إشعار"}</span></div>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{localized(notification.body)}</p>
            {typeof notificationData.image_url === "string" && (notificationData.image_url.startsWith("/") && !notificationData.image_url.startsWith("//") || notificationData.image_url.startsWith("https://")) ? <Image src={notificationData.image_url} alt="صورة العرض" width={800} height={450} unoptimized className="mt-3 max-h-56 w-full rounded-xl object-cover" referrerPolicy="no-referrer" /> : null}
            <p className="mt-2 text-xs text-[var(--muted)]">{new Date(notification.created_at).toLocaleString("ar-EG")}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              {!notification.is_read ? <form action={markNotificationRead}><input type="hidden" name="notification_id" value={notification.id} /><button className="text-xs font-bold text-[var(--brand-orange)]">تحديد كمقروء</button></form> : null}
              <Link href={href} className="text-xs font-bold text-[var(--brand-orange)]">فتح الإشعار</Link>
              <form action={archiveNotification}><input type="hidden" name="notification_id" value={notification.id} /><button className="inline-flex items-center gap-1 text-xs text-[var(--muted)]"><Archive size={14} />أرشفة</button></form>
            </div>
          </div></div>
        </article>;
      })}
    </div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد إشعارات جديدة.</p>}
  </section>;
}
