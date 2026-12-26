import { appOrigins } from "@/lib/app-origins";

const allowedLocalPath = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\");

/** Resolve role-owned notification destinations without rendering another app's page in the storefront. */
export function resolveStorefrontAppPath(value: unknown, fallback = "/account/orders") {
  const path = allowedLocalPath(value) ? value : fallback;
  if (path === "/admin" || path.startsWith("/admin/") || path === "/merchant" || path.startsWith("/merchant/")) return `${appOrigins.control}${path}`;
  if (path === "/driver" || path.startsWith("/driver/")) return `${appOrigins.driver}${path}`;
  return path;
}
