"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { refreshCurrentPage } from "@/app/actions";

const PULL_DISTANCE = 72;
const MAX_DISTANCE = 112;
const REFRESH_TIMEOUT = 15000;

type PullRefreshEvent = CustomEvent<{ waitUntil: (promise: Promise<unknown>) => void }>;

export function PullToRefresh() {
  const pathname = usePathname();
  const startY = useRef<number | null>(null);
  const startTarget = useRef<EventTarget | null>(null);
  const refreshing = useRef(false);
  const distanceRef = useRef(0);
  const [distance, setDistance] = useState(0);
  const [status, setStatus] = useState<"idle" | "pulling" | "refreshing" | "success" | "error">("idle");

  const finish = useCallback((succeeded: boolean) => {
    refreshing.current = false;
    setStatus(succeeded ? "success" : "error");
    distanceRef.current = 0;
    setDistance(0);
    window.setTimeout(() => setStatus("idle"), 1200);
  }, []);

  const refresh = useCallback(() => {
    if (refreshing.current) return;
    refreshing.current = true;
    setStatus("refreshing");
    distanceRef.current = PULL_DISTANCE;
    setDistance(PULL_DISTANCE);
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      distanceRef.current = 0;
      setDistance(0);
      setStatus("error");
      window.setTimeout(() => setStatus("idle"), 1200);
    }, REFRESH_TIMEOUT);
    void (async () => {
      try {
        await refreshCurrentPage(pathname);
        const clientRefreshes: Promise<unknown>[] = [];
        window.dispatchEvent(new CustomEvent("matjark:pull-refresh", {
          detail: { waitUntil: (promise: Promise<unknown>) => clientRefreshes.push(promise) },
        }) as PullRefreshEvent);
        await Promise.all(clientRefreshes);
        if (!timedOut) finish(true);
      } catch {
        if (!timedOut) finish(false);
      } finally {
        window.clearTimeout(timeout);
        if (timedOut) refreshing.current = false;
      }
    })();
  }, [pathname, finish]);

  useEffect(() => {
    if (!navigator.maxTouchPoints && !window.matchMedia("(pointer: coarse)").matches) return;
    const canPull = (touchTarget?: EventTarget | null) => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && (active.closest("input, textarea, select, [contenteditable='true']") || active.closest("[role='dialog']"))) return false;
      if (window.scrollY > 1) return false;
      const target = touchTarget instanceof Element ? touchTarget : document.elementFromPoint(window.innerWidth / 2, 1);
      if (target?.closest("[data-no-pull-refresh], [role='dialog'], [role='menu'], [data-carousel], [data-horizontal-scroll]")) return false;
      if (target?.closest("[data-preserve-on-refresh='true']")) return false;
      let element: Element | null = target;
      while (element) {
        const style = window.getComputedStyle(element);
        if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight && element.scrollTop > 0) return false;
        element = element.parentElement;
      }
      return true;
    };
    const onTouchStart = (event: TouchEvent) => {
      if (!canPull() || refreshing.current || event.touches.length !== 1) {
        startY.current = null;
        startTarget.current = null;
        return;
      }
      startY.current = event.touches[0].clientY;
      startTarget.current = event.target;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (startY.current === null || refreshing.current || event.touches.length !== 1) return;
      const delta = event.touches[0].clientY - startY.current;
      if (delta <= 0) return;
      if (canPull(startTarget.current)) {
        event.preventDefault();
        setStatus("pulling");
        const nextDistance = Math.min(MAX_DISTANCE, delta * 0.55);
        distanceRef.current = nextDistance;
        setDistance(nextDistance);
      }
    };
    const onTouchEnd = () => {
      if (startY.current === null) return;
      startY.current = null;
      startTarget.current = null;
      if (distanceRef.current >= PULL_DISTANCE) refresh();
      else {
        distanceRef.current = 0;
        setDistance(0);
        setStatus("idle");
      }
    };
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, [refresh]);

  if (status === "idle" && distance === 0) return null;
  const progress = Math.min(1, distance / PULL_DISTANCE);
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const message = status === "pulling"
    ? progress >= 1 ? "اترك للتحديث" : "اسحب لتحديث الصفحة"
    : status === "refreshing"
      ? "جارٍ تحديث البيانات"
      : status === "success"
        ? "تم تحديث البيانات"
        : "تعذر التحديث";
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      data-pull-to-refresh
      data-state={status}
      dir="rtl"
      className={`pull-refresh-indicator pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[120] mx-auto flex h-12 w-fit max-w-[calc(100vw-1.5rem)] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-[var(--ink)] shadow-[0_12px_36px_rgba(40,42,45,.16)] backdrop-blur-xl ${
        status === "error"
          ? "border-red-200 bg-[var(--surface-raised)]"
          : "border-[var(--line)] bg-[var(--surface-raised)]/95"
      }`}
      style={{
        transform: `translateY(${reduced ? 0 : Math.min(distance - 56, 56)}px)`,
        transition: status === "pulling" ? "none" : "transform 220ms cubic-bezier(0.2, 0.75, 0.25, 1), opacity 180ms ease",
        opacity: status === "pulling" ? Math.max(0.35, progress) : 1,
      }}
    >
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
        status === "success"
          ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
          : status === "error"
            ? "bg-red-50 text-red-600"
            : "bg-[var(--accent-soft)] text-[var(--brand-orange)]"
      }`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`pull-refresh-ring h-7 w-7 ${status === "refreshing" && !reduced ? "pull-refresh-spin" : ""}`} fill="none">
          <circle className="pull-refresh-track" cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"/>
          <circle
            className="pull-refresh-progress"
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="56.55"
            strokeDashoffset={status === "pulling" ? 56.55 * (1 - progress) : status === "refreshing" ? 36 : 0}
          />
          {status === "success"
            ? <path className="pull-refresh-state-icon" d="m8 12 2.5 2.5L16.5 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            : status === "error"
              ? <path className="pull-refresh-state-icon" d="M12 8v5m0 3h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              : <path className="pull-refresh-state-icon" d="M12 7v9m-3-3 3 3 3-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>}
        </svg>
      </span>
      <span className="pr-1 text-xs font-bold">{message}</span>
    </div>
  );
}
