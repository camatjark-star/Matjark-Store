"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export function OrdersRefreshControl() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        startTransition(() => router.refresh());
      }
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, startTransition]);

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-[var(--muted)]">تحديث تلقائي كل 30 ثانية</span>
      <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-bold disabled:cursor-wait disabled:opacity-60">
        {pending ? "جارٍ التحديث…" : "تحديث الآن"}
      </button>
    </div>
  );
}
