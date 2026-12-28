import { appOrigins, appRoutes } from "@/lib/app-origins";

const externalAppPaths = ["/admin", "/merchant", "/become-merchant", "/account/merchant-application", "/driver"];

export function safeAuthDestination(value: string | null, fallback: string = appRoutes.store, origin = appOrigins.customer) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")
    || /[\u0000-\u001f\u007f]/.test(value) || /%(?:25)*(?:2f|5c)/i.test(value)) return fallback;

  try {
    const destination = new URL(value, origin);
    if (destination.origin !== origin) return fallback;
    let pathname = destination.pathname;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const decoded = decodeURIComponent(pathname);
      if (decoded === pathname) break;
      pathname = decoded;
    }
    if (/[\\\u0000-\u001f\u007f]/.test(pathname)
      || externalAppPaths.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return fallback;
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return fallback;
  }
}

export function createAuthCallbackUrl(next: string | null, origin = appOrigins.customer) {
  const callbackOrigin = typeof window !== "undefined" && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
    ? window.location.origin
    : origin;
  const callback = new URL(appRoutes.authCallback, callbackOrigin);
  callback.searchParams.set("next", safeAuthDestination(next, appRoutes.store));
  return callback.toString();
}
