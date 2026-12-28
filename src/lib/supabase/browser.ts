import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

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
  let raw = single ?? [...cookies.entries()]
    .filter(([name]) => /^sb-.+-auth-token\.\d+$/.test(name))
    .sort(([left], [right]) => Number(left.split(".").at(-1)) - Number(right.split(".").at(-1)))
    .map(([, value]) => value)
    .join("");
  if (!raw) return;

  try {
    if (raw.startsWith("base64-")) raw = atob(raw.slice("base64-".length));
    const session = JSON.parse(decodeURIComponent(raw));
    const accessToken = typeof session.access_token === "string" ? session.access_token : "";
    if (!accessToken) return;
    const encodedPayload = accessToken.split(".")[1];
    if (!encodedPayload) return;
    const payload = JSON.parse(atob(encodedPayload.replace(/-/g, "+").replace(/_/g, "/")));
    const expiresAt = typeof payload.exp === "number" ? payload.exp * 1000 : 0;
    if (expiresAt > 0 && expiresAt <= Date.now()) {
      for (const name of cookies.keys()) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
      }
    }
  } catch {
    for (const name of cookies.keys()) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }

  if (typeof window !== "undefined") {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && (/^sb-.+-auth-token(?:\.[0-9]+)?$/.test(key) || key === "matjark-customer-auth")) {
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
