import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";
import { shouldDiscardSupabaseSession } from "@/lib/supabase/auth-errors";

let browserClient: SupabaseClient | null = null;

function clearExpiredSupabaseSession(url: string) {
  if (typeof document === "undefined") return;
  let projectRef: string;
  try {
    projectRef = new URL(url).hostname.split(".")[0] ?? "";
  } catch {
    return;
  }
  if (!projectRef) return;

  const prefix = `sb-${projectRef}-auth-token`;
  const cookies = new Map<string, string>();
  for (const cookie of document.cookie.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0) continue;
    const name = cookie.slice(0, separator).trim();
    if (name === prefix || name.startsWith(`${prefix}.`)) {
      cookies.set(name, cookie.slice(separator + 1).trim());
    }
  }

  if (!cookies.size) return;
  const single = cookies.get(prefix);
  const chunks = [...cookies.entries()]
    .filter(([name]) => name.startsWith(`${prefix}.`) && /^\d+$/.test(name.slice(prefix.length + 1)))
    .sort(([left], [right]) => Number(left.slice(prefix.length + 1)) - Number(right.slice(prefix.length + 1)));
  const hasContinuousChunks = chunks.length > 0
    && chunks.every(([name], index) => Number(name.slice(prefix.length + 1)) === index);
  const raw = single ?? (hasContinuousChunks ? chunks.map(([, value]) => value).join("") : "");
  if (raw && !shouldDiscardSupabaseSession(raw)) return;

  for (const name of cookies.keys()) {
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
  if (typeof window !== "undefined") {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && (key === prefix || key.startsWith(`${prefix}.`) || key === "matjark-customer-auth")) {
        window.localStorage.removeItem(key);
        index -= 1;
      }
    }
  }
}

export function createClient() {
  if (!browserClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase is not configured");
    clearExpiredSupabaseSession(url);
    browserClient = createBrowserClient(url, key, {
      cookieOptions: supabaseCookieOptions,
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return browserClient;
}
