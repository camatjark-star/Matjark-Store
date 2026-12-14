import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

let service: SupabaseClient;
let email = "";
let password = "";
let userId = "";
let vendorId = "";
let optedInCustomerId = "";
let optedOutCustomerId = "";
let optedInCustomerEmail = "";
let optedInCustomerPassword = "";
const code = `E2E${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;

function assertLocalConfig() {
  if (process.env.MATJARK_RUN_LOCAL_E2E !== "1") throw new Error("Local E2E opt-in missing.");
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
  const expectedPort = process.env.MATJARK_LOCAL_SUPABASE_PORT || "54321";
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname) || url.port !== expectedPort) throw new Error("Refusing a non-isolated Supabase database.");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Local service role key missing.");
}

test.beforeAll(async () => {
  assertLocalConfig();
  service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
  email = `coupon-${randomUUID()}@example.test`;
  password = `Matjark-${randomUUID()}!`;
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Local coupon E2E" } });
  if (error || !data.user) throw new Error(`Cannot create local coupon test user: ${error?.message ?? "missing user"}`);
  userId = data.user.id;
  const { error: profileError } = await service.from("profiles").update({ role: "super_admin", is_active: true }).eq("id", userId);
  if (profileError) throw new Error(`Cannot grant local coupon test role: ${profileError.message}`);
  const { data: vendor, error: vendorError } = await service.from("vendors").insert({
    owner_id: userId,
    business_name: `Local Coupon Store ${randomUUID().slice(0, 6)}`,
    owner_name: "Local coupon test",
    phone: "+201000000000",
    email,
    commercial_register: "LOCAL-TEST",
    tax_number: "LOCAL-TEST",
    store_address: "Local test address",
    national_id_front_url: "https://example.test/front.jpg",
    national_id_back_url: "https://example.test/back.jpg",
    status: "approved",
    approved_by: userId,
    approved_at: new Date().toISOString(),
  }).select("id").single();
  if (vendorError || !vendor) throw new Error(`Cannot create local approved vendor: ${vendorError?.message ?? "missing vendor"}`);
  vendorId = vendor.id;

  optedInCustomerEmail = `coupon-opt-in-${randomUUID()}@example.test`;
  optedInCustomerPassword = `Coupon-${randomUUID()}!`;
  const { data: optedIn, error: optedInError } = await service.auth.admin.createUser({ email: optedInCustomerEmail, password: optedInCustomerPassword, email_confirm: true });
  if (optedInError || !optedIn.user) throw new Error(`Cannot create opted-in local customer: ${optedInError?.message ?? "missing user"}`);
  optedInCustomerId = optedIn.user.id;
  const { error: optedInProfileError } = await service.from("profiles").update({ role: "customer", is_active: true }).eq("id", optedInCustomerId);
  if (optedInProfileError) throw new Error(`Cannot set opted-in customer role: ${optedInProfileError.message}`);
  const { error: optedInPreferenceError } = await service.from("notification_preferences").insert({ user_id: optedInCustomerId, category: "marketing_offers", marketing_consent: true, push_enabled: false, email_enabled: false });
  if (optedInPreferenceError) throw new Error(`Cannot enable local marketing consent: ${optedInPreferenceError.message}`);

  const { data: optedOut, error: optedOutError } = await service.auth.admin.createUser({ email: `coupon-opt-out-${randomUUID()}@example.test`, password: `Coupon-${randomUUID()}!`, email_confirm: true });
  if (optedOutError || !optedOut.user) throw new Error(`Cannot create opted-out local customer: ${optedOutError?.message ?? "missing user"}`);
  optedOutCustomerId = optedOut.user.id;
  const { error: optedOutProfileError } = await service.from("profiles").update({ role: "customer", is_active: true }).eq("id", optedOutCustomerId);
  if (optedOutProfileError) throw new Error(`Cannot set opted-out customer role: ${optedOutProfileError.message}`);
  const { error: optedOutPreferenceError } = await service.from("notification_preferences").insert({ user_id: optedOutCustomerId, category: "marketing_offers", marketing_consent: false, push_enabled: false, email_enabled: false });
  if (optedOutPreferenceError) throw new Error(`Cannot set opted-out local preference: ${optedOutPreferenceError.message}`);
});

test.afterAll(async () => {
  if (!service) return;
  const { data: testCoupons } = await service.from("coupons").select("id").eq("code", code);
  const couponIds = (testCoupons ?? []).map(coupon => coupon.id);
  if (couponIds.length) await service.from("notifications").delete().in("data->>coupon_id", couponIds);
  if (vendorId) await service.from("coupons").delete().eq("vendor_id", vendorId);
  if (vendorId) await service.from("vendors").delete().eq("id", vendorId);
  for (const customerId of [optedInCustomerId, optedOutCustomerId]) {
    if (customerId) {
      await service.from("notification_preferences").delete().eq("user_id", customerId);
      await service.from("notifications").delete().eq("user_id", customerId);
      await service.auth.admin.deleteUser(customerId);
    }
  }
  if (userId) {
    await service.from("audit_logs").delete().eq("actor_id", userId).eq("entity_type", "coupon");
    await service.auth.admin.deleteUser(userId);
  }
});

async function login(page: Page, loginEmail = email, loginPassword = password) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(loginEmail);
  await page.locator('input[name="password"]').fill(loginPassword);
  await page.locator("form").filter({ has: page.locator('input[name="email"]') }).locator("button").click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

test("admin coupon creation is listed and notifies opted-in customers", async ({ page, browser }) => {
  await login(page);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/admin/coupons");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "إنشاء الكوبون" }) });
  await form.locator('input[name="code"]').fill(code);
  await form.locator('select[name="vendor_id"]').selectOption(vendorId);
  await form.locator('input[name="discount_value"]').fill("10");
  await form.getByRole("button", { name: "إنشاء الكوبون" }).click();
  await expect(page).toHaveURL(/created=1/);  const authenticated = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
  const loginResult = await authenticated.auth.signInWithPassword({ email, password });
  if (loginResult.error) throw new Error(`Local client login failed: ${loginResult.error.message}`);
  const directRead = await authenticated.from("coupons").select("id,code,vendor_id,category_id,product_id,discount_type,discount_value,min_order_amount,max_discount_amount,starts_at,ends_at,usage_limit,used_count,per_customer_limit,is_active,vendor:vendors(business_name)").order("created_at", { ascending: false }).limit(200);
  if (directRead.error) throw new Error(`Admin coupon select failed: ${directRead.error.code} ${directRead.error.message}`);
  await expect(page.getByRole("status").filter({ hasText: "تم إنشاء الكوبون" })).toBeVisible();
  await expect(page.getByText(code, { exact: false })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "تعذر جلب الكوبونات" })).toHaveCount(0);
  const { data: coupon, error: couponError } = await service.from("coupons").select("id,code,vendor_id").eq("code", code).single();
  if (couponError || !coupon) throw new Error(`Coupon write did not persist: ${couponError?.message ?? "missing coupon"}`);

  const { data: optedInNotifications, error: optedInNotificationError } = await service.from("notifications").select("id,title,body,category,data").eq("user_id", optedInCustomerId).eq("data->>coupon_id", coupon.id);
  if (optedInNotificationError) throw new Error(`Cannot read opted-in coupon notification: ${optedInNotificationError.message}`);
  expect(optedInNotifications).toHaveLength(1);
  expect(optedInNotifications?.[0]?.category).toBe("marketing_offers");
  expect(optedInNotifications?.[0]?.body).toMatchObject({ ar: expect.stringContaining(code) });

  const { data: optedOutNotifications, error: optedOutNotificationError } = await service.from("notifications").select("id").eq("user_id", optedOutCustomerId).eq("data->>coupon_id", coupon.id);
  if (optedOutNotificationError) throw new Error(`Cannot verify opted-out notification preference: ${optedOutNotificationError.message}`);
  expect(optedOutNotifications).toHaveLength(0);
  const { data: pushQueue, error: pushQueueError } = await service.from("push_delivery_outbox").select("id,status").eq("notification_id", optedInNotifications![0]!.id).single();
  if (pushQueueError || !pushQueue) throw new Error(`Coupon notification was not queued for push delivery: ${pushQueueError?.message ?? "missing outbox row"}`);
  const customerPage = await browser.newPage();
  await login(customerPage, optedInCustomerEmail, optedInCustomerPassword);
  await customerPage.goto("/account/notifications");
  await expect(customerPage.getByText(code, { exact: false })).toBeVisible();
  await customerPage.close();
  expect(errors).toEqual([]);
});


