"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { subscribeToRealtimeTable } from "@/lib/supabase/realtime";

export function OrdersRefreshControl({ vendorId }: { vendorId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [connection, setConnection] = useState<"connecting" | "live" | "polling" | "offline">("connecting");

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        startTransition(() => router.refresh());
      }
    };
    let fallbackTimer: number | null = null;
    let unsubscribeRealtime: (() => void) | null = null;
    const stopFallback = () => {
      if (fallbackTimer !== null) window.clearInterval(fallbackTimer);
      fallbackTimer = null;
    };
    const startFallback = () => {
      stopFallback();
      if (!navigator.onLine) {
        setConnection("offline");
        return;
      }
      setConnection("polling");
      fallbackTimer = window.setInterval(refresh, 30_000);
    };
    const onOffline = () => {
      stopFallback();
      setConnection("offline");
    };
    const onOnline = () => setConnection("connecting");

    try {
      unsubscribeRealtime = subscribeToRealtimeTable({
        table: "orders",
        filter: `vendor_id=eq.${vendorId}`,
        identity: `vendor:${vendorId}`,
        callback: refresh,
        onStatus: (status) => {
        if (status === "SUBSCRIBED") {
          stopFallback();
          setConnection(navigator.onLine ? "live" : "offline");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          startFallback();
        }
        },
      });
    } catch {
      startFallback();
    }

    if (!navigator.onLine) queueMicrotask(() => setConnection("offline"));
    window.addEventListener("focus", refresh);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      stopFallback();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      unsubscribeRealtime?.();
    };
  }, [router, startTransition, vendorId]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${connection === "live" ? "bg-[#eef5df] text-[#64852e]" : connection === "offline" ? "bg-red-50 text-red-700" : "bg-orange-50 text-orange-800"}`}>
        <span className={`h-2 w-2 rounded-full ${connection === "live" ? "bg-[#749a37]" : connection === "offline" ? "bg-red-500" : "bg-[#f7941d]"}`} />
        {connection === "live" ? "متصل بالتحديث الفوري" : connection === "offline" ? "غير متصل — التحديث اليدوي متاح" : connection === "polling" ? "Poll احتياطي كل 30 ثانية" : "جارٍ الاتصال بالتحديث الفوري"}
      </span>
      <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-bold disabled:cursor-wait disabled:opacity-60">
        {pending ? "جارٍ التحديث…" : "تحديث الآن"}
      </button>
    </div>
  );
}
