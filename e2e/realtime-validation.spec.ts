import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

let service: SupabaseClient;
const createdUserEmails: string[] = [];
const createdUserIds: string[] = [];
const createdVendorIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdOrderNumbers: string[] = [];
let fixtures: {
  customerA: { id: string; email: string; password: string };
  customerB: { id: string; email: string; password: string };
  merchant: { id: string; email: string; password: string };
  vendorId: string;
  categoryId: string;
};

function assertLocalConfig() {
  if (process.env.MATJARK_RUN_LOCAL_E2E !== "1") throw new Error("Local E2E opt-in missing.");
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
  const port = process.env.MATJARK_LOCAL_SUPABASE_PORT || "54321";
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname) || url.port !== port) throw new Error("Refusing non-local Supabase.");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Local service role key missing.");
}

async function createUser(role: "customer" | "vendor", prefix: string) {
  const password = `Realtime-${randomUUID()}!`;
  const email = `${prefix}-${role}-${randomUUID()}@example.test`;
  createdUserEmails.push(email);
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Realtime ${role}` } });
  if (error || !data.user) throw new Error(`Could not create test user: ${error?.message ?? "missing user"}`);
  createdUserIds.push(data.user.id);
  const { error: profileError } = await service.from("profiles").update({ role, is_active: true }).eq("id", data.user.id);
  if (profileError) throw new Error(profileError.message);
  return { id: data.user.id, email, password };
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator("form").filter({ has: page.locator('input[name="email"]') }).locator("button").click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

test.beforeAll(async () => {
  assertLocalConfig();
  service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const prefix = `realtime-${randomUUID()}`;
  const customerA = await createUser("customer", `${prefix}-a`);
  const customerB = await createUser("customer", `${prefix}-b`);
  const merchant = await createUser("vendor", `${prefix}-merchant`);
  const vendorId = randomUUID();
  const categoryId = randomUUID();
  createdVendorIds.push(vendorId);
  createdCategoryIds.push(categoryId);
  const { error: vendorError } = await service.from("vendors").insert({
    id: vendorId,
    owner_id: merchant.id,
    business_name: `Realtime Store ${prefix}`,
    owner_name: "Realtime Merchant",
    phone: "01000000000",
    email: merchant.email,
    commercial_register: prefix,
    tax_number: prefix,
    store_address: "Local test",
    status: "approved",
    is_open: true,
  });
  if (vendorError) throw new Error(vendorError.message);
  const { error: categoryError } = await service.from("categories").insert({
    id: categoryId,
    name: { ar: "Realtime tests", en: "Realtime tests" },
    slug: `${prefix}-category`,
    is_active: true,
  });
  if (categoryError) throw new Error(categoryError.message);
  fixtures = { customerA, customerB, merchant, vendorId, categoryId };
});

test.afterAll(async () => {
  if (!service) return;
  const cleanupFailures: string[] = [];
  const userIds = new Set(createdUserIds);
  if (createdUserEmails.length) {
    const { data, error } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) cleanupFailures.push("auth user lookup");
    else {
      for (const user of data.users) {
        if (user.email && createdUserEmails.includes(user.email)) userIds.add(user.id);
      }
    }
  }
  for (const userId of userIds) {
    const { error } = await service.from("notifications").delete().eq("user_id", userId);
    if (error) cleanupFailures.push("notifications");
  }
  if (createdOrderNumbers.length) {
    const { error } = await service.from("orders").delete().in("order_number", createdOrderNumbers);
    if (error) cleanupFailures.push("orders");
  }
  for (const vendorId of createdVendorIds) {
    const { error } = await service.from("vendors").delete().eq("id", vendorId);
    if (error) cleanupFailures.push("vendors");
  }
  for (const categoryId of createdCategoryIds) {
    const { error } = await service.from("categories").delete().eq("id", categoryId);
    if (error) cleanupFailures.push("categories");
  }
  for (const userId of userIds) {
    const { error } = await service.auth.admin.deleteUser(userId);
    if (error) cleanupFailures.push("auth users");
  }
  if (cleanupFailures.length) throw new Error(`Synthetic fixture cleanup failed: ${[...new Set(cleanupFailures)].join(", ")}`);
});

test("Realtime notifications and merchant order updates are isolated and cleaned", async ({ page, context }) => {
  await login(page, fixtures.customerA.email, fixtures.customerA.password);
  await page.goto("/account/notifications");

  const secretMarker = `Realtime private ${randomUUID()}`;
  await service.from("notifications").insert({
    user_id: fixtures.customerA.id,
    title: { ar: secretMarker, en: secretMarker },
    body: { ar: "Private notification", en: "Private notification" },
    data: { href: "/account/notifications" },
  });
  await expect(page.getByText(secretMarker, { exact: true })).toBeVisible({ timeout: 30_000 });

  await page.goto("/merchant/orders");
  await expect(page).toHaveURL(/\/account\?denied=admin|\/become-merchant/);
  await page.context().clearCookies();

  await login(page, fixtures.merchant.email, fixtures.merchant.password);
  await page.goto("/merchant/orders");
  const orderNumber = `RT-${randomUUID().slice(0, 8).toUpperCase()}`;
  createdOrderNumbers.push(orderNumber);
  await service.from("orders").insert({
    order_number: orderNumber,
    customer_id: fixtures.customerA.id,
    vendor_id: fixtures.vendorId,
    status: "pending",
    payment_method: "cash",
    subtotal: 25,
    discount_amount: 0,
    total_amount: 25,
  });
  await expect(page.getByText(orderNumber, { exact: true })).toBeVisible({ timeout: 30_000 });

  await context.setOffline(true);
  await expect(page.getByText(/غير متصل|Poll احتياطي/)).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await expect(page.getByText(/متصل بالتحديث الفوري|Poll احتياطي/)).toBeVisible({ timeout: 30_000 });

  await page.goto("/merchant");
  await page.goto("/store");
  await page.goto("/login");
  await page.locator("button").filter({ hasText: /تسجيل الخروج|خروج/ }).count();

  await login(page, fixtures.customerB.email, fixtures.customerB.password);
  await page.goto("/account/notifications");
  await expect(page.getByText(secretMarker, { exact: true })).toHaveCount(0);
});
