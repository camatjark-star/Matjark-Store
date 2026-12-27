const production = process.env.NODE_ENV === "production";

function appOrigin(value: string | undefined, development: string, live: string) {
  const candidate = value?.trim() || (production ? live : development);
  const parsed = new URL(candidate);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password
    || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("App URLs must be valid HTTP(S) origins without a path.");
  }
  return parsed.origin;
}

/** Public base URLs for navigation between the three separately deployed apps. */
export const appOrigins = Object.freeze({
  customer: appOrigin(
    process.env.NEXT_PUBLIC_CUSTOMER_APP_URL || (production ? process.env.NEXT_PUBLIC_APP_URL : undefined),
    "http://localhost:3000",
    "https://matjark.store",
  ),
  control: appOrigin(process.env.NEXT_PUBLIC_CONTROL_APP_URL, "http://localhost:3001", "https://control.matjark.store"),
  driver: appOrigin(process.env.NEXT_PUBLIC_DRIVER_APP_URL, "http://localhost:3002", "https://driver.matjark.store"),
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
  welcome: "/welcome",
  controlAdmin: "/admin",
  controlMerchant: "/merchant",
  controlMerchantApplication: "/become-merchant",
  controlMerchantApplicationLegacy: "/account/merchant-application",
  driverPortal: "/driver",
  driverRegistration: "/driver/register",
});
