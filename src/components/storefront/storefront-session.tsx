"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

type StorefrontSession = {
  loaded: boolean;
  userId: string | null;
  isAdmin: boolean;
  isVendor: boolean;
  isDriver: boolean;
};

const emptySession: StorefrontSession = { loaded: false, userId: null, isAdmin: false, isVendor: false, isDriver: false };
const StorefrontSessionContext = createContext<StorefrontSession>(emptySession);

export function StorefrontSessionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [snapshot, setSnapshot] = useState<StorefrontSession | null>(null);
  const [mounted, setMounted] = useState(false);
  const chromeHidden = pathname === "/"
    || pathname.startsWith("/login") || pathname.startsWith("/register") || pathname.startsWith("/reset-password")
    || pathname.startsWith("/account/update-password")
    || /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname)
    || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");

  useEffect(() => {
    const mountedFrame = window.requestAnimationFrame(() => setMounted(true));
    let active = true;
    let generation = 0;
    let sessionLoadTimer: number | null = null;
    let queuedUserId: string | null | undefined;
    let unsubscribe: (() => void) | undefined;
    let removeRefreshListeners: (() => void) | undefined;
    if (chromeHidden) {
      return () => {
        window.cancelAnimationFrame(mountedFrame);
        active = false;
        generation += 1;
      };
    }
    const initialize = async () => {
      try {
        const { createClient } = await import("@/lib/supabase/browser");
        if (!active) return;
        const client = createClient();
        const loadSession = async (knownUserId?: string | null) => {
          const currentGeneration = ++generation;
          let userId = knownUserId ?? null;
          try {
            if (knownUserId === undefined) {
              const { data, error } = await client.auth.getSession();
              if (error) throw error;
              userId = data.session?.user.id ?? null;
            }
            if (!userId) {
              if (active && currentGeneration === generation) {
                setSnapshot({ ...emptySession, loaded: true });
              }
              return;
            }

            const { data: profile, error } = await client.from("profiles").select("role").eq("id", userId).maybeSingle();
            if (error) throw error;
            if (active && currentGeneration === generation) {
              setSnapshot({
                loaded: true,
                userId,
                isAdmin: profile?.role === "admin" || profile?.role === "super_admin",
                isVendor: profile?.role === "vendor",
                isDriver: profile?.role === "driver",
              });
            }
          } catch (error) {
            console.warn("Could not load storefront session state.", getSafeErrorDetails(error));
            if (active && currentGeneration === generation) {
              setSnapshot({ loaded: true, userId, isAdmin: false, isVendor: false, isDriver: false });
            }
          }
        };

        const scheduleSessionLoad = (knownUserId?: string | null) => {
          queuedUserId = knownUserId;
          if (sessionLoadTimer !== null) window.clearTimeout(sessionLoadTimer);
          sessionLoadTimer = window.setTimeout(() => {
            sessionLoadTimer = null;
            const userId = queuedUserId;
            queuedUserId = undefined;
            void loadSession(userId);
          }, 0);
        };

        void loadSession();
        const { data: { subscription } } = client.auth.onAuthStateChange((event: AuthChangeEvent, authSession: Session | null) => {
          if (event === "INITIAL_SESSION") return;
          scheduleSessionLoad(authSession?.user.id ?? null);
        });
        unsubscribe = () => subscription.unsubscribe();
        const refreshSession = () => scheduleSessionLoad();
        window.addEventListener("focus", refreshSession);
        window.addEventListener("matjark:pull-refresh", refreshSession);
        removeRefreshListeners = () => {
          window.removeEventListener("focus", refreshSession);
          window.removeEventListener("matjark:pull-refresh", refreshSession);
        };
      } catch (error) {
        console.warn("Could not initialize storefront session state.", getSafeErrorDetails(error));
        if (active) setSnapshot({ ...emptySession, loaded: true });
      }
    };
    void initialize();

    return () => {
      active = false;
      generation += 1;
      if (sessionLoadTimer !== null) window.clearTimeout(sessionLoadTimer);
      unsubscribe?.();
      removeRefreshListeners?.();
    };
  }, [chromeHidden]);

  const session = !mounted
    ? emptySession
    : chromeHidden
      ? { ...emptySession, loaded: true }
      : snapshot ?? emptySession;
  return <StorefrontSessionContext.Provider value={session}>{children}</StorefrontSessionContext.Provider>;
}

export function useStorefrontSession() {
  return useContext(StorefrontSessionContext);
}
