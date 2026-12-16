"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

type StorefrontSession = {
  loaded: boolean;
  userId: string | null;
  isAdmin: boolean;
  isVendor: boolean;
};

const emptySession: StorefrontSession = { loaded: false, userId: null, isAdmin: false, isVendor: false };
const StorefrontSessionContext = createContext<StorefrontSession>(emptySession);

export function StorefrontSessionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [snapshot, setSnapshot] = useState<{ pathname: string; session: StorefrontSession } | null>(null);
  const chromeHidden = pathname === "/" || pathname.startsWith("/admin") || pathname.startsWith("/merchant")
    || pathname.startsWith("/login") || pathname.startsWith("/register") || pathname.startsWith("/reset-password")
    || pathname.startsWith("/account/update-password")
    || /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname)
    || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");

  useEffect(() => {
    if (chromeHidden) return;
    let active = true;
    let generation = 0;
    let client: ReturnType<typeof createClient>;
    try {
      client = createClient();
    } catch (error) {
      console.error("Could not initialize storefront session state.", error);
      window.setTimeout(() => {
        if (active) setSnapshot({ pathname, session: { ...emptySession, loaded: true } });
      }, 0);
      return;
    }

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
            setSnapshot({ pathname, session: { ...emptySession, loaded: true } });
          }
          return;
        }

        const { data: profile, error } = await client.from("profiles").select("role").eq("id", userId).maybeSingle();
        if (error) throw error;
        if (active && currentGeneration === generation) {
          setSnapshot({
            pathname,
            session: {
              loaded: true,
              userId,
              isAdmin: profile?.role === "admin" || profile?.role === "super_admin",
              isVendor: profile?.role === "vendor",
            },
          });
        }
      } catch (error) {
        console.error("Could not load storefront session state.", error);
        if (active && currentGeneration === generation) {
          setSnapshot({ pathname, session: { loaded: true, userId, isAdmin: false, isVendor: false } });
        }
      }
    };

    void loadSession();
    const { data: { subscription } } = client.auth.onAuthStateChange((event, authSession) => {
      if (event === "INITIAL_SESSION") return;
      window.setTimeout(() => { void loadSession(authSession?.user.id ?? null); }, 0);
    });
    const refreshSession = () => { void loadSession(); };
    window.addEventListener("focus", refreshSession);
    window.addEventListener("matjark:pull-refresh", refreshSession);

    return () => {
      active = false;
      generation += 1;
      subscription.unsubscribe();
      window.removeEventListener("focus", refreshSession);
      window.removeEventListener("matjark:pull-refresh", refreshSession);
    };
  }, [chromeHidden, pathname]);

  const session = chromeHidden ? { ...emptySession, loaded: true } : snapshot?.pathname === pathname ? snapshot.session : emptySession;
  return <StorefrontSessionContext.Provider value={session}>{children}</StorefrontSessionContext.Provider>;
}

export function useStorefrontSession() {
  return useContext(StorefrontSessionContext);
}
