"use client";

import { useEffect, useState } from "react";

function decodeKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

async function registerSubscription(subscription: PushSubscription) {
  const response = await fetch("/api/push/subscriptions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  return response.ok;
}

export function PushSubscriptionToggle() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const available = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!available || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(async (registration) => {
      if (active) setSupported(true);
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;
      const status = await fetch(`/api/push/subscriptions?endpoint=${encodeURIComponent(subscription.endpoint)}`, { cache: "no-store" });
      if (status.ok && (await status.json()).registered) {
        if (active) setEnabled(true);
        return;
      }
      const saved = await registerSubscription(subscription);
      if (active) {
        setEnabled(saved);
        if (!saved) setMessage("تعذر تأكيد حفظ اشتراك هذا الجهاز على الخادم.");
      }
    }).catch(() => {
      if (active) setMessage("تعذر تهيئة إشعارات هذا المتصفح.");
    });
    return () => { active = false; };
  }, []);

  async function toggle() {
    if (busy || !supported) return;
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const response = await fetch("/api/push/subscriptions", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        if (!response.ok) throw new Error("تعذر إلغاء تسجيل هذا الجهاز من الخادم.");
        await existing.unsubscribe();
        setEnabled(false);
        setMessage("تم إيقاف إشعارات هذا الجهاز.");
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("لم يتم منح إذن الإشعارات.");
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
        });
        const saved = await registerSubscription(subscription);
        if (!saved) {
          await subscription.unsubscribe();
          throw new Error("تعذر حفظ اشتراك الجهاز على الخادم.");
        }
        setEnabled(true);
        setMessage("تم تسجيل هذا الجهاز لاستقبال الإشعارات.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تحديث اشتراك الإشعارات.");
    } finally {
      setBusy(false);
    }
  }

  if (!supported) return <p className="mt-4 rounded-xl bg-[var(--surface)] p-3 text-xs text-[var(--muted)]">إشعارات المتصفح غير متاحة قبل إعداد VAPID ودعم المتصفح.</p>;
  return <div className="mt-4 rounded-xl border border-[var(--line)] p-4" dir="rtl">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-extrabold">إشعارات الهاتف والمتصفح</h2><p className="mt-1 text-xs text-[var(--muted)]">استقبل تحديثات الطلبات والدعم حتى عند إغلاق متجرك.</p></div>
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={enabled} className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50">
        {busy ? "جارٍ الحفظ…" : enabled ? "إيقاف هذا الجهاز" : "تفعيل هذا الجهاز"}
      </button>
    </div>
    {message ? <p role="status" className="mt-2 text-xs text-[var(--muted)]">{message}</p> : null}
  </div>;
}
