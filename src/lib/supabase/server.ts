import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createSupabaseFetchTracker, registerSupabaseFetchTracker } from "@/lib/performance-diagnostics";

export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  const cookieStore = await cookies();
  const tracker = process.env.MATJARK_PERF_DIAGNOSTICS === "1" ? createSupabaseFetchTracker() : null;
  const client = createServerClient(url, key, {
    ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components can't mutate cookies; proxy.ts refreshes sessions.
        }
      },
    },
  });
  if (tracker) registerSupabaseFetchTracker(client, tracker);
  return client;
}
