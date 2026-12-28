const production = process.env.NODE_ENV === "production";
export const CUSTOMER_APP_PRODUCTION_ORIGIN = "https://matjark.store";
export const CONTROL_APP_PRODUCTION_ORIGIN = "https://control.matjark.store";
export const DRIVER_APP_PRODUCTION_ORIGIN = "https://driver.matjark.store";

function appOrigin(value: string | undefined, development: string, live: string) {
  const candidate = value?.trim() || (production ? live : development);
  const parsed = new URL(candidate);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password
    || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("App URLs must be valid HTTP(S) origins without a path.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (production && (parsed.protocol !== "https:" || hostname === "localhost" || hostname.endsWith(".localhost")
    || hostname === "127.0.0.1" || hostname === "[::1]")) {
    throw new Error("Production app URLs must use a public HTTPS origin.");
  }
  return parsed.origin;
}

/** Public base URLs for navigation between the three separately deployed apps. */
export const appOrigins = Object.freeze({
  customer: appOrigin(
    production ? CUSTOMER_APP_PRODUCTION_ORIGIN : process.env.NEXT_PUBLIC_CUSTOMER_APP_URL || process.env.NEXT_PUBLIC_APP_URL,
    "http://localhost:3000",
    CUSTOMER_APP_PRODUCTION_ORIGIN,
  ),
  control: appOrigin(production ? undefined : process.env.NEXT_PUBLIC_CONTROL_APP_URL, "http://localhost:3001", CONTROL_APP_PRODUCTION_ORIGIN),
  driver: appOrigin(production ? undefined : process.env.NEXT_PUBLIC_DRIVER_APP_URL, "http://localhost:3002", DRIVER_APP_PRODUCTION_ORIGIN),
});

export const appRoutes = Object.freeze({
  store: "/store",
  account: "/account",
  login: "/login",
  register: "/register",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  updatePassword: "/account/update-password",
  authCallback: "/auth/callback",
  externalAppRedirect: "/external-app-redirect",
  welcome: "/welcome",
  controlAdmin: "/admin",
  controlMerchant: "/merchant",
  controlMerchantApplication: "/become-merchant",
  controlMerchantApplicationLegacy: "/account/merchant-application",
  driverPortal: "/driver",
  driverRegistration: "/driver/register",
});
