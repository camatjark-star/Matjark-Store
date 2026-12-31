import { appOrigins, appRoutes, CUSTOMER_APP_PRODUCTION_ORIGIN } from "@/lib/app-origins";

const externalAppPaths = ["/admin", "/merchant", "/become-merchant", "/account/merchant-application", "/driver", appRoutes.externalAppRedirect];
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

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

export function resolveAuthCallbackOrigin(
  isProduction: boolean,
  browserLocation?: { hostname: string; origin: string },
  configuredOrigin = appOrigins.customer,
) {
  if (isProduction) return CUSTOMER_APP_PRODUCTION_ORIGIN;
  if (browserLocation && localHosts.has(browserLocation.hostname)) return browserLocation.origin;
  return configuredOrigin;
}

export function createAuthCallbackUrl(next: string | null, origin = appOrigins.customer) {
  const browserLocation = typeof window === "undefined"
    ? undefined
    : { hostname: window.location.hostname, origin: window.location.origin };
  const callbackOrigin = resolveAuthCallbackOrigin(process.env.NODE_ENV === "production", browserLocation, origin);
  const callback = new URL(appRoutes.authCallback, callbackOrigin);
  callback.searchParams.set("next", safeAuthDestination(next, appRoutes.store));
  return callback.toString();
}

export function createAuthFailureUrl(next: string | null, origin = appOrigins.customer, reason?: string) {
  const destination = safeAuthDestination(next, appRoutes.store, origin);
  const isRecovery = destination === appRoutes.updatePassword;
  const failure = new URL(isRecovery ? appRoutes.resetPassword : appRoutes.login, origin);
  failure.searchParams.set("auth", isRecovery ? "recovery_failed" : "google_failed");
  if (!isRecovery && reason) failure.searchParams.set("reason", reason);
  if (!isRecovery) failure.searchParams.set("next", destination);
  return failure.toString();
}
