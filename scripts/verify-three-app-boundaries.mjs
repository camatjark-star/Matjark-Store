import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const filesUnder = (relative) => {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) return [];
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const child = path.join(absolute, entry.name);
    return entry.isDirectory() ? filesUnder(path.relative(root, child)) : [path.relative(root, child)];
  });
};
const sourceFiles = (project) => {
  const absolute = path.join(root, project);
  if (!fs.existsSync(absolute)) return [];
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const child = path.join(absolute, entry.name);
    return entry.isDirectory() ? sourceFiles(path.relative(root, child)) : [path.relative(root, child)];
  });
};

const customerForbidden = [
  "src/app/admin", "src/app/merchant", "src/app/driver",
  "src/app/become-merchant", "src/app/account/merchant-application",
  "src/app/api/admin", "src/app/api/merchant", "src/app/api/drivers",
  "src/components/admin", "src/components/merchant", "src/components/drivers",
];
for (const directory of customerForbidden) {
  const remaining = filesUnder(directory);
  assert.equal(remaining.length, 0, `Customer app still contains ${directory}: ${remaining.join(", ")}`);
}

for (const route of [
  "src/app/api/invoices/archive/route.ts",
  "src/app/api/payments/webhook-retries/route.ts",
  "src/app/api/notifications/campaigns/deliver/route.ts",
  "src/app/api/push/deliver/route.ts",
  "src/app/api/products/export/route.ts",
]) assert.equal(fs.existsSync(path.join(root, route)), false, `Customer app still contains portal route ${route}`);

const customerActions = [...read("src/app/actions.ts").matchAll(/^export async function ([A-Za-z0-9_]+)/gm)].map((match) => match[1]);
const permittedActions = new Set([
  "refreshCurrentPage", "updateCartItem", "createParentOrder", "applyCouponToCart", "removeCouponFromCart",
  "createAddress", "updateProfile", "markNotificationRead", "markAllNotificationsRead", "archiveNotification",
  "rateDriverForOrder", "saveNotificationPreferences",
]);
assert.deepEqual(customerActions.sort(), [...permittedActions].sort(), "Customer Server Action exports crossed app boundaries");
const marketplaceActions = [...read("src/app/used-market/actions.ts").matchAll(/^export async function ([A-Za-z0-9_]+)/gm)].map((match) => match[1]);
assert.deepEqual(marketplaceActions.sort(), ["deleteOwnerListing", "updateOwnerListingStatus"], "Customer used-market actions crossed app boundaries");

const customerImports = sourceFiles("src").filter((file) => /\.(?:ts|tsx)$/.test(file));
for (const file of customerImports) {
  const content = read(file);
  assert.doesNotMatch(content, /@\/components\/(?:admin|merchant|drivers)\//, `${file} imports a portal component`);
}

for (const [project, expected] of [
  ["Matjark-Control", ["src/app/admin/layout.tsx", "src/app/merchant/layout.tsx"]],
  ["Matjark-Driver", ["src/app/driver/(portal)/layout.tsx", "src/app/driver/register/page.tsx"]],
]) {
  for (const relative of expected) assert.equal(fs.existsSync(path.join(root, "..", project, relative)), true, `${project} is missing ${relative}`);
}
assert.match(fs.readFileSync(path.join(root, "..", "Matjark-Control/src/app/admin/layout.tsx"), "utf8"), /requireAdmin/);
assert.match(fs.readFileSync(path.join(root, "..", "Matjark-Control/src/app/merchant/layout.tsx"), "utf8"), /requireMerchant/);
assert.match(fs.readFileSync(path.join(root, "..", "Matjark-Driver/src/app/driver/(portal)/layout.tsx"), "utf8"), /requireDriver/);
assert.match(read("src/proxy.ts"), /appOrigins\.control/);
assert.match(read("src/proxy.ts"), /appOrigins\.driver/);
assert.match(read("src/proxy.ts"), /not_found/);
const storefrontNavigation = read("src/components/storefront/storefront-navigation.tsx");
assert.match(storefrontNavigation, /appOrigins\.control\}\$\{appRoutes\.controlMerchant\}/);
assert.match(storefrontNavigation, /appOrigins\.control\}\$\{appRoutes\.controlMerchantApplication\}/);
assert.match(storefrontNavigation, /appOrigins\.driver\}\$\{appRoutes\.driverPortal\}/);
assert.match(read("src/components/storefront/storefront-partner-footer.tsx"), /appOrigins\.control\}\/merchant/);
assert.match(read("src/components/storefront/storefront-partner-footer.tsx"), /appOrigins\.control\}\/become-merchant/);
assert.match(read("src/components/storefront/storefront-partner-footer.tsx"), /appOrigins\.driver\}\/driver\/register/);
assert.match(read("src/components/storefront/storefront-partner-footer.tsx"), /appOrigins\.driver\}\/driver`/);
assert.match(read("src/app/account/page.tsx"), /appOrigins\.control\}\/merchant/);
assert.match(read("src/app/account/page.tsx"), /appOrigins\.driver\}\/driver\/register/);
assert.match(read("src/lib/app-path.ts"), /appOrigins\.control/);
assert.match(read("src/lib/app-path.ts"), /appOrigins\.driver/);

const appOrigins = read("src/lib/app-origins.ts");
for (const value of ["localhost:3000", "localhost:3001", "localhost:3002", "https://matjark.store", "https://control.matjark.store", "https://driver.matjark.store"]) assert.ok(appOrigins.includes(value), `Missing app origin ${value}`);
for (const [project, cookie] of [["Matjark", "matjark-customer-auth"], ["Matjark-Control", "matjark-control-auth"], ["Matjark-Driver", "matjark-driver-auth"]]) {
  const browserClient = read(path.join("..", project, "src/lib/supabase/browser.ts"));
  const proxy = read(path.join("..", project, "src/proxy.ts"));
  const cookieOptionsPath = path.join("..", project, "src/lib/supabase/cookie-options.ts");
  const cookieOptions = fs.existsSync(path.join(root, cookieOptionsPath))
    ? read(cookieOptionsPath)
    : "";
  const cookieNameIsConfigured = browserClient.includes(cookie) || cookieOptions.includes(cookie);
  assert.ok(cookieNameIsConfigured, `${project} does not isolate localhost auth cookies`);
  assert.ok(proxy.includes(cookie) || proxy.includes("supabaseCookieOptions"), `${project} proxy cookie configuration differs`);
}

console.log("Three-app boundary checks passed: customer portal routes/APIs/components are absent; customer actions are scoped; destination apps and role guards are present; cross-app URLs and local cookies are configured.");
