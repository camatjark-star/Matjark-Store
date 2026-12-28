export function isInvalidRefreshTokenError(error: unknown) {
  if (!error || typeof error !== "object" || !("message" in error)) return false;
  return typeof error.message === "string" && /invalid refresh token/i.test(error.message);
}

export function clearInvalidStorefrontSession() {
  if (typeof document === "undefined") return;

  for (const cookie of document.cookie.split(";")) {
    const rawName = cookie.split("=")[0]?.trim();
    if (!rawName) continue;
    if (/^sb-.+-auth-token(?:\.[0-9]+)?$/.test(rawName) || rawName === "matjark-customer-auth") {
      document.cookie = `${rawName}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key && (/^sb-.+-auth-token$/.test(key) || key === "matjark-customer-auth")) {
      window.localStorage.removeItem(key);
      index -= 1;
    }
  }
}
