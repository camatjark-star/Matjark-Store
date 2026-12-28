"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Bell, CheckCheck } from "lucide-react";
import { localized } from "@/lib/marketplace";
import { createClient } from "@/lib/supabase/browser";
import { subscribeToRealtimeTable } from "@/lib/supabase/realtime";
import { resolveStorefrontAppPath } from "@/lib/app-path";

type InboxNotification = {
  id: string;
  title: unknown;
  body: unknown;
  data: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
};

function notificationRetryDelay(attempt: number) {
  return 250 * (2 ** attempt);
}

async function withNotificationFetchRetry<T>(
  operation: () => Promise<T>,
  retries = 2,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= retries) throw error;
      await new Promise((resolve) => window.setTimeout(resolve, notificationRetryDelay(attempt)));
      attempt += 1;
    }
  }
}

export function NotificationBell({ userId, placement = "header" }: { userId: string | null; placement?: "header" | "bottom" }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [realtimeHealthy, setRealtimeHealthy] = useState(false);
  const refreshInFlight = useRef<Promise<boolean> | null>(null);
  const initialRefreshUser = useRef<string | null>(null);
  const failureLogged = useRef(false);
  const itemsRef = useRef<InboxNotification[]>([]);
  const markingRead = useRef(new Set<string>());

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const refresh = useCallback(async () => {
    if (!userId) return false;
    if (!navigator.onLine) {
      setLoadFailed(true);
      setInitialLoading(false);
      setRetrying(false);
      return false;
    }
    if (document.visibilityState === "hidden") return false;
    if (refreshInFlight.current) return refreshInFlight.current;
    const request = (async () => {
      try {
        const result = await withNotificationFetchRetry(async () => {
          const db = createClient();
          const response = await Promise.all([
            db.from("notifications").select("id,title,body,data,is_read,created_at").eq("user_id", userId).eq("is_archived", false).order("created_at", { ascending: false }).limit(6),
            db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_archived", false).eq("is_read", false),
          ]);
          if (response[0].error || response[1].error) throw response[0].error || response[1].error;
          return response;
        });
        const [{ data, error: listError }, { count, error: countError }] = result;
        if (listError || countError) throw listError ?? countError;
        setLoadFailed(false);
        failureLogged.current = false;
        const nextItems = (data ?? []) as InboxNotification[];
        const unique = new Map(nextItems.map((item) => [item.id, item]));
        const sortedItems = [...unique.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
        itemsRef.current = sortedItems;
        setItems(sortedItems);
        setUnread(count ?? 0);
        return true;
      } catch (error) {
        if (!failureLogged.current) {
          console.warn("Notification inbox is temporarily unavailable; it will retry with backoff.", error);
          failureLogged.current = true;
        }
        if (itemsRef.current.length === 0) setLoadFailed(true);
        return false;
      } finally {
        setInitialLoading(false);
        setRetrying(false);
      }
    })();
    refreshInFlight.current = request;
    try {
      return await request;
    } finally {
      if (refreshInFlight.current === request) refreshInFlight.current = null;
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const onPullRefresh = () => {
      if (!rootRef.current?.getClientRects().length) return;
      void refresh();
    };
    window.addEventListener("matjark:pull-refresh", onPullRefresh);
    return () => window.removeEventListener("matjark:pull-refresh", onPullRefresh);
  }, [userId, refresh]);

  useEffect(() => {
    if (!userId) return;
    let unsubscribeRealtime: (() => void) | null = null;
    try {
      unsubscribeRealtime = subscribeToRealtimeTable({
        table: "notifications",
        filter: `user_id=eq.${userId}`,
        identity: `user:${userId}`,
        callback: () => { void refresh(); },
        onStatus: (status) => setRealtimeHealthy(status === "SUBSCRIBED"),
      });
    } catch (error) {
      console.warn("Notification Realtime subscription unavailable; polling fallback remains active.", error);
    }
    return () => {
      setRealtimeHealthy(false);
      unsubscribeRealtime?.();
    };
  }, [userId, refresh]);

  useEffect(() => {
    if (!userId) {
      initialRefreshUser.current = null;
      return;
    }
    let stopped = false;
    let pollTimer: number | null = null;
    let pollFailures = 0;
    const stopPoll = () => {
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      pollTimer = null;
    };
    const schedulePoll = (delay = 30000) => {
      stopPoll();
      if (stopped || realtimeHealthy || !navigator.onLine || document.visibilityState === "hidden") return;
      pollTimer = window.setTimeout(async () => {
        pollTimer = null;
        if (stopped || realtimeHealthy) return;
        const succeeded = await refresh();
        pollFailures = succeeded ? 0 : Math.min(pollFailures + 1, 4);
        schedulePoll(Math.min(30000 * (2 ** pollFailures), 120000));
      }, delay);
    };
    if (initialRefreshUser.current !== userId) {
      initialRefreshUser.current = userId;
      queueMicrotask(() => { void refresh(); });
    }
    schedulePoll();
    const onOnline = () => {
      pollFailures = 0;
      void refresh();
      schedulePoll();
    };
    const onOffline = () => stopPoll();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") stopPoll();
      else {
        pollFailures = 0;
        void refresh();
        schedulePoll();
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopped = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopPoll();
    };
  }, [userId, refresh, realtimeHealthy]);

  if (!userId) return null;

  async function openNotification(item: InboxNotification) {
    const href = resolveStorefrontAppPath(item.data?.href, item.data?.application_id ? "/admin/merchant-requests" : "/account/orders");
    if (!href.startsWith("http")) router.prefetch(href);
    setOpen(false);
    if (!item.is_read) {
      if (!markingRead.current.has(item.id)) {
        markingRead.current.add(item.id);
        setItems((current) => {
          const next = current.map((notification) => notification.id === item.id ? { ...notification, is_read: true } : notification);
          itemsRef.current = next;
          return next;
        });
        setUnread((current) => Math.max(0, current - 1));
        try {
          const db = createClient();
          const { error } = await db.from("notifications").update({ is_read: true }).eq("id", item.id).eq("user_id", userId);
          markingRead.current.delete(item.id);
          if (error) {
            console.warn("Could not mark notification read.", error);
            void refresh();
          }
        } catch (error) {
          markingRead.current.delete(item.id);
          console.warn("Could not mark notification read.", error);
          void refresh();
        }
      }
    }
    if (href.startsWith("http")) window.location.assign(href);
    else router.push(href);
  }

  function archive(item: InboxNotification) {
    setItems((current) => {
      const next = current.filter((notification) => notification.id !== item.id);
      itemsRef.current = next;
      return next;
    });
    if (!item.is_read) setUnread((current) => Math.max(0, current - 1));
    try {
      const db = createClient();
      void db.from("notifications").update({ is_archived: true }).eq("id", item.id).eq("user_id", userId)
        .then(({ error }: { error: { message?: string } | null }) => {
          if (error) {
            console.warn("Could not archive notification.", error);
            void refresh();
          }
        });
    } catch (error) {
      console.warn("Could not archive notification.", error);
      void refresh();
    }
  }

  function markAllRead() {
    setItems((current) => {
      const next = current.map((notification) => ({ ...notification, is_read: true }));
      itemsRef.current = next;
      return next;
    });
    setUnread(0);
    try {
      const db = createClient();
      void db.from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_archived", false).eq("is_read", false)
        .then(({ error }: { error: { message?: string } | null }) => {
          if (error) {
            console.warn("Could not mark notifications read.", error);
            void refresh();
          }
        });
    } catch (error) {
      console.warn("Could not mark notifications read.", error);
      void refresh();
    }
  }

  function togglePanel() {
    setOpen((current) => {
      const next = !current;
      if (next) {
        setInitialLoading(items.length === 0);
        setRetrying(false);
        if (items.length === 0) void refresh();
      }
      return next;
    });
  }

  function retry() {
    setRetrying(true);
    setInitialLoading(items.length === 0);
    setLoadFailed(false);
    void refresh();
  }

  return <div ref={rootRef} className={`relative ${placement === "bottom" ? "notification-bell-bottom flex flex-col items-center" : "notification-bell-header"}`}>
    <button type="button" onClick={togglePanel} aria-label={`الإشعارات، ${unread} غير مقروء`}
      aria-expanded={open} className="relative grid h-10 w-10 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]">
      <Bell size={20} />
      {unread > 0 ? <span className="absolute -left-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--brand-orange)] px-1 text-[10px] font-black text-white">{unread > 99 ? "٩٩+" : unread}</span> : null}
    </button>
    {placement === "bottom" ? <span className="text-[10px] leading-3 text-[var(--muted)]">الإشعارات</span> : null}
    {open ? <section dir="rtl" aria-label="أحدث الإشعارات" className="notification-panel absolute left-0 top-12 z-[80] flex max-h-[min(42rem,calc(100dvh-6rem))] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--ink)] shadow-xl">
      <header className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
        <h2 className="font-extrabold">الإشعارات{unread ? ` (${unread})` : ""}</h2>
        {unread ? <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-orange)]"><CheckCheck size={15} />قراءة الكل</button> : null}
      </header>
      {initialLoading && items.length === 0 ? (
        <div role="status" aria-label="جارٍ تحميل الإشعارات" className="grid gap-3 p-4">
          {[1,2,3].map((item)=><div key={item} className="animate-pulse rounded-xl border border-[var(--line)] p-3"><div className="h-3 w-2/3 rounded bg-[var(--surface)]"/><div className="mt-2 h-3 w-full rounded bg-[var(--surface)]"/><div className="mt-2 h-3 w-1/3 rounded bg-[var(--surface)]"/></div>)}
        </div>
      ) : items.length ? <ul className="notification-panel-list max-h-[65vh] divide-y divide-[var(--line)] overflow-y-auto">
        {items.map((item) => <li key={item.id} className={`flex items-start gap-2 px-3 py-3 ${item.is_read ? "" : "bg-[#f7faef]"}`}>
          <button type="button" onClick={() => void openNotification(item)} className="min-w-0 flex-1 text-right">
            <span className="block truncate text-sm font-extrabold">{localized(item.title as string | Record<string, string> | null)}</span>
            <span className="mt-1 line-clamp-2 block text-xs leading-5 text-[var(--muted)]">{localized(item.body as string | Record<string, string> | null)}</span>
            <time className="mt-1 block text-[10px] text-[var(--muted)]">{new Date(item.created_at).toLocaleString("ar-EG")}</time>
          </button>
          <button type="button" onClick={() => void archive(item)} aria-label="أرشفة الإشعار" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)]"><Archive size={15} /></button>
        </li>)}
      </ul> : loadFailed ? (
        <div role="alert" className="grid gap-3 p-6 text-center"><p className="text-sm text-[var(--muted)]">تعذر تحميل الإشعارات من الخادم.</p><button type="button" disabled={retrying} onClick={retry} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--line)] px-4 text-xs font-bold">{retrying?"جارٍ إعادة المحاولة":"إعادة المحاولة"}</button></div>
      ) : <p className="p-6 text-center text-sm text-[var(--muted)]">لا توجد إشعارات جديدة.</p>}
      <Link href="/account/notifications" onClick={() => setOpen(false)} className="block border-t border-[var(--line)] p-3 text-center text-xs font-bold text-[var(--brand-orange)]">عرض كل الإشعارات</Link>
    </section> : null}
  </div>;
}
