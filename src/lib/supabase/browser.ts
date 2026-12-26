import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  return createBrowserClient(url, key, {
    // Browser cookies are shared across localhost ports. Isolate app sessions
    // during development without changing existing production cookie names.
    cookieOptions: process.env.NODE_ENV === "production" ? undefined : { name: "matjark-customer-auth" },
  });
}
