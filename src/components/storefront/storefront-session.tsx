"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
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
  const chromeHidden = pathname === "/"
    || pathname.startsWith("/login") || pathname.startsWith("/register") || pathname.startsWith("/reset-password")
    || pathname.startsWith("/account/update-password")
    || /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname)
    || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");

  useEffect(() => {
    if (chromeHidden) return;
    let active = true;
    let generation = 0;
    let unsubscribe: (() => void) | undefined;
    let removeRefreshListeners: (() => void) | undefined;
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

        void loadSession();
        const { data: { subscription } } = client.auth.onAuthStateChange((event, authSession) => {
          if (event === "INITIAL_SESSION") return;
          void loadSession(authSession?.user.id ?? null);
        });
        unsubscribe = () => subscription.unsubscribe();
        const refreshSession = () => { void loadSession(); };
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
      unsubscribe?.();
      removeRefreshListeners?.();
    };
  }, [chromeHidden]);

  const session = chromeHidden ? { ...emptySession, loaded: true } : snapshot ?? emptySession;
  return <StorefrontSessionContext.Provider value={session}>{children}</StorefrontSessionContext.Provider>;
}

export function useStorefrontSession() {
  return useContext(StorefrontSessionContext);
}
