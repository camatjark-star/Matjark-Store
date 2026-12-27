import { appOrigins, appRoutes } from "@/lib/app-origins";

const allowedLocalPath = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\");

/** Resolve role-owned notification destinations without rendering another app's page in the storefront. */
export function resolveStorefrontAppPath(value: unknown, fallback = "/account/orders") {
  const path = allowedLocalPath(value) ? value : fallback;
  if (path === appRoutes.controlAdmin || path.startsWith(`${appRoutes.controlAdmin}/`)
    || path === appRoutes.controlMerchant || path.startsWith(`${appRoutes.controlMerchant}/`)) return `${appOrigins.control}${path}`;
  if (path === appRoutes.driverPortal || path.startsWith(`${appRoutes.driverPortal}/`)) return `${appOrigins.driver}${path}`;
  return path;
}
