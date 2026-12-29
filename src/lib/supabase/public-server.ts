import "server-only";
import { createClient } from "@supabase/supabase-js";
import {
  createSupabaseFetchTracker,
  isPerformanceDiagnosticsEnabled,
  registerSupabaseFetchTracker,
} from "@/lib/performance-diagnostics";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export function createPublicServerClient() {
  if (!supabaseUrl || !supabaseKey) throw new Error("Supabase is not configured");

  const tracker = isPerformanceDiagnosticsEnabled() ? createSupabaseFetchTracker() : null;
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(tracker ? { global: { fetch: tracker.fetch } } : {}),
  });
  if (tracker) registerSupabaseFetchTracker(client, tracker);
  return client;
}
