import { createServerClient } from "@supabase/ssr";
import { cache } from "react";
import { cookies } from "next/headers";
import { createSupabaseFetchTracker, isPerformanceDiagnosticsEnabled, logLocalServerPerformance, registerSupabaseFetchTracker } from "@/lib/performance-diagnostics";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

// React.cache is scoped to one Server Component request. It avoids repeating the
// asynchronous Next cookie-store lookup for each parallel storefront shelf while
// keeping every user's cookie store isolated from all other requests.
const getRequestCookieStore = cache(async () => cookies());

export type CookieWriteObservation = { ok: true; count: number } | { ok: false; count: number; errorName: string };
export type CreateServerClientOptions = { onCookieWrite?: (observation: CookieWriteObservation) => void };

export async function createClient(clientOptions?: CreateServerClientOptions) {
  const initializationStartedAt = performance.now();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  const cookieReadStartedAt = performance.now();
  const cookieStore = await getRequestCookieStore();
  const cookieReadMs = Number((performance.now() - cookieReadStartedAt).toFixed(1));
  const clientConstructionStartedAt = performance.now();
  const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
  const client = createServerClient(url, key, {
    cookieOptions: supabaseCookieOptions,
    auth: { flowType: "pkce", autoRefreshToken: false, detectSessionInUrl: false, persistSession: true },
    ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          clientOptions?.onCookieWrite?.({ ok: true, count: cookiesToSet.length });
        } catch (error) {
          clientOptions?.onCookieWrite?.({
            ok: false,
            count: cookiesToSet.length,
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          if (clientOptions?.onCookieWrite) throw error;
          // Server Components can't mutate cookies; proxy.ts refreshes sessions.
        }
      },
    },
  });
  if (tracker) registerSupabaseFetchTracker(client, tracker);
  logLocalServerPerformance("matjark_supabase_client_init", {
    cookieReadMs,
    clientConstructionMs: Number((performance.now() - clientConstructionStartedAt).toFixed(1)),
    totalMs: Number((performance.now() - initializationStartedAt).toFixed(1)),
  });
  return client;
}
