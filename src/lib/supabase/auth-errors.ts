export function isInvalidRefreshTokenError(error: unknown) {
  if (!error || typeof error !== "object" || !("message" in error)) return false;
  return typeof error.message === "string" && /invalid refresh token/i.test(error.message);
}

export function shouldDiscardSupabaseSession(cookieValue: string, now = Date.now()) {
  try {
    let value = decodeURIComponent(cookieValue);
    if (value.startsWith("base64-")) {
      const base64 = value.slice("base64-".length).replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
      value = new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
    }

    const session = JSON.parse(value) as { access_token?: unknown; expires_at?: unknown };
    if (typeof session.access_token !== "string") return true;

    let expiresAt = typeof session.expires_at === "number" ? session.expires_at * 1000 : 0;
    if (!expiresAt) {
      const payload = session.access_token.split(".")[1];
      if (!payload) return true;
      const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
      const claims = JSON.parse(new TextDecoder().decode(
        Uint8Array.from(binary, (character) => character.charCodeAt(0)),
      )) as { exp?: unknown };
      expiresAt = typeof claims.exp === "number" ? claims.exp * 1000 : 0;
    }

    return !expiresAt || expiresAt <= now + 15_000;
  } catch {
    return true;
  }
}

export function clearInvalidStorefrontSession() {
  if (typeof document === "undefined") return;

  for (const cookie of document.cookie.split(";")) {
    const rawName = cookie.split("=")[0]?.trim();
    if (!rawName) continue;
    if (/^(?:sb-.+-auth-token(?:\.[0-9]+)?|matjark-customer-auth)/.test(rawName)) {
      document.cookie = `${rawName}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key && (/^sb-.+-auth-token(?:\.[0-9]+)?$/.test(key) || key === "matjark-customer-auth")) {
      window.localStorage.removeItem(key);
      index -= 1;
    }
  }
}
