"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";

export function CartLink({ userId, initialCount }: { userId: string | null; initialCount: number }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initialCount);
  const requestInFlight = useRef(false);
  const hasMounted = useRef(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!userId) {
        setCount(0);
        return;
      }
      if (requestInFlight.current || !navigator.onLine || document.visibilityState === "hidden") return;
      requestInFlight.current = true;
      try {
        const db = createClient();
        const { data, error } = await db.from("cart_items").select("quantity,carts!inner(user_id)").eq("carts.user_id", userId);
        if (error) throw error;
        const nextCount = (data ?? []).reduce((total, item) => {
          const quantity = Number(item.quantity);
          return total + (Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0);
        }, 0);
        if (active) setCount(nextCount);
      } catch (error) {
        if (active) console.warn("Could not refresh the customer cart count.", error);
      } finally {
        requestInFlight.current = false;
      }
    };
    const refreshOnVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const refreshAfterCartChange = () => void refresh();

    if (hasMounted.current) void refresh();
    hasMounted.current = true;
    window.addEventListener("focus", refreshAfterCartChange);
    window.addEventListener("online", refreshAfterCartChange);
    window.addEventListener("matjark:cart-updated", refreshAfterCartChange);
    document.addEventListener("visibilitychange", refreshOnVisible);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshAfterCartChange);
      window.removeEventListener("online", refreshAfterCartChange);
      window.removeEventListener("matjark:cart-updated", refreshAfterCartChange);
      document.removeEventListener("visibilitychange", refreshOnVisible);
    };
  }, [pathname, userId]);

  const visibleCount = Number.isSafeInteger(count) && count > 0 ? count : 0;
  return <Link href="/cart" aria-label={visibleCount ? `السلة، ${visibleCount} منتج` : "السلة"}
    className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]">
    <ShoppingBag size={20} strokeWidth={1.9}/>
    {visibleCount > 0 ? <span className="absolute -left-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border border-[var(--surface-raised)] bg-[var(--brand-green)] px-1 text-[9px] font-black text-white">{visibleCount > 99 ? "٩٩+" : visibleCount.toLocaleString("ar-EG")}</span> : null}
  </Link>;
}
