"use client";

import { useEffect, useState } from "react";

function decodeKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

export function PushSubscriptionToggle() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const available = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!available) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(async (registration) => {
      setSupported(Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY));
      const subscription = await registration.pushManager.getSubscription();
      setEnabled(Boolean(subscription));
    }).catch(() => setMessage("Push notifications could not be initialized."));
  }, []);

  async function toggle() {
    if (busy || !supported) return;
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const response = await fetch("/api/push/subscriptions", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: existing.endpoint }) });
        if (!response.ok) throw new Error("Could not remove push subscription.");
        await existing.unsubscribe();
        setEnabled(false);
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Notification permission was not granted.");
        const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) });
        const response = await fetch("/api/push/subscriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });
        if (!response.ok) { await subscription.unsubscribe(); throw new Error("Could not save push subscription."); }
        setEnabled(true);
      }
      setMessage(enabled ? "Push notifications disabled." : "Push notifications enabled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Push subscription failed.");
    } finally { setBusy(false); }
  }

  if (!supported) return <p className="mt-4 rounded-xl bg-[var(--surface)] p-3 text-xs text-[var(--muted)]">Web Push is unavailable until this browser and VAPID configuration are ready.</p>;
  return <div className="mt-4 rounded-xl border border-[var(--line)] p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold">Browser push notifications</h2><p className="mt-1 text-xs text-[var(--muted)]">Receive order and support updates when Matjark is closed.</p></div>
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={enabled} className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50">{busy ? "Saving…" : enabled ? "Disable push" : "Enable push"}</button>
    </div>{message ? <p role="status" className="mt-2 text-xs text-[var(--muted)]">{message}</p> : null}
  </div>;
}
