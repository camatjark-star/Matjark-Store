import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

let admin: SupabaseClient;
let email = "";
let password = "";
let userId = "";
const prefix = `banner-${randomUUID()}`;
const uploadedUrls = new Set<string>();
const testTitles: string[] = [];

function assertLocalConfig() {
  if (process.env.MATJARK_RUN_LOCAL_E2E !== "1") throw new Error("Local E2E opt-in missing.");
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
  const expectedPort = process.env.MATJARK_LOCAL_SUPABASE_PORT || "54321";
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname) || url.port !== expectedPort) throw new Error("Refusing a non-isolated Supabase database.");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Local service role key missing.");
}

async function localAdmin() {
  assertLocalConfig();
  admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
  email = `${prefix}@example.test`;
  password = `Matjark-${randomUUID()}!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Local banner E2E" } });
  if (error || !data.user) throw new Error(`Cannot create local banner test user: ${error?.message ?? "missing user"}`);
  userId = data.user.id;
  const { error: roleError } = await admin.from("profiles").update({ role: "super_admin", is_active: true }).eq("id", userId);
  if (roleError) throw new Error(`Cannot grant local banner test role: ${roleError.message}`);
}

test.beforeAll(localAdmin);

test.afterAll(async () => {
  if (!admin) return;
  const { data } = await admin.from("banners").select("id,title,image_desktop,image_mobile").limit(500);
  const testRows = (data ?? []).filter(row => testTitles.includes(String((row.title as Record<string, unknown> | null)?.ar ?? "")));
  for (const row of testRows) {
    uploadedUrls.add(row.image_desktop);
    if (row.image_mobile) uploadedUrls.add(row.image_mobile);
  }
  if (testRows.length) await admin.from("banners").delete().in("id", testRows.map(row => row.id));
  const paths = [...uploadedUrls].map(storagePath).filter((path): path is string => Boolean(path));
  if (paths.length) await admin.storage.from("store-media").remove(paths);
  if (userId) await admin.auth.admin.deleteUser(userId);
});

function storagePath(value: string) {
  try {
    const pathname = new URL(value).pathname;
    const marker = "/storage/v1/object/public/store-media/";
    const at = pathname.indexOf(marker);
    return at >= 0 ? decodeURIComponent(pathname.slice(at + marker.length)) : null;
  } catch { return null; }
}

async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator("form").filter({ has: page.locator('input[name="email"]') }).locator("button").click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

async function uploadImage(form: ReturnType<Page["locator"]>, index: number, color: { r: number; g: number; b: number }) {
  const bytes = await sharp({ create: { width: 2000, height: 1200, channels: 3, background: color } }).png().toBuffer();
  await form.locator('input[type="file"]').nth(index).setInputFiles({ name: `banner-${index}.png`, mimeType: "image/png", buffer: bytes });
  const fieldName = index === 0 ? "image_desktop" : "image_mobile";
  await expect(form.locator(`input[name="${fieldName}"]`)).not.toHaveValue("", { timeout: 30_000 });
  const value = await form.locator(`input[name="${fieldName}"]`).inputValue();
  expect(value).toMatch(/\.webp(?:\?|$)/);
  const path = storagePath(value);
  if (!path) throw new Error("Uploaded banner URL is not a local Storage URL.");
  const stored = await admin.storage.from("store-media").download(path);
  if (stored.error || !stored.data) throw new Error(`Could not read uploaded WebP: ${stored.error?.message ?? "missing file"}`);
  expect(stored.data.type).toBe("image/webp");
  const metadata = await sharp(Buffer.from(await stored.data.arrayBuffer())).metadata();
  expect(metadata.format).toBe("webp");
  expect(metadata.width).toBeLessThanOrEqual(1600);
  expect(metadata.height).toBeLessThanOrEqual(1600);
  uploadedUrls.add(value);
}

async function createBanner(page: Page, title: string, order: number, duration: number, color: { r: number; g: number; b: number }, options?: { mobile?: boolean; startAt?: string }) {
  testTitles.push(title);
  const form = page.locator("form").filter({ has: page.getByRole("heading", { name: "إضافة بنر" }) });
  await form.locator('input[name="title"]').fill(title);
  await form.locator('input[name="sort_order"]').fill(String(order));
  await form.locator('input[name="display_duration_seconds"]').fill(String(duration));
  if (options?.startAt) await form.locator('input[name="starts_at"]').fill(options.startAt);
  await uploadImage(form, 0, color);
  if (options?.mobile) await uploadImage(form, 1, { r: 20, g: 120, b: 210 });
  await form.getByRole("button", { name: "رفع ونشر البنر" }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 });
}

async function expectCarouselImageLoaded(section: ReturnType<Page["locator"]>) {
  const image = section.locator("picture img");
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0), { timeout: 30_000 }).toBe(true);
  const failedImages = await section.locator("img").evaluateAll(nodes => nodes.filter(node => {
    const image = node as HTMLImageElement;
    return image.complete && image.naturalWidth === 0;
  }).length);
  expect(failedImages).toBe(0);
}

test("banner admin CRUD, schedule, order, carousel timing, and responsive images", async ({ page, browserName }, testInfo) => {
  await login(page);
  const titleA = `${prefix}-A`;
  const titleB = `${prefix}-B`;
  testTitles.push(titleA, titleB);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const futureInput = future.toISOString().slice(0, 16);

  await page.goto("/admin/banners");
  await createBanner(page, titleA, 10, 3, { r: 170, g: 50, b: 50 }, { mobile: true });
  await createBanner(page, titleB, 20, 3, { r: 40, g: 150, b: 80 }, { startAt: futureInput });

  const { data: scheduledRows, error: scheduledReadError } = await admin.from("banners").select("id,title,starts_at,ends_at,display_duration_seconds,image_desktop,image_mobile");
  if (scheduledReadError) throw new Error(scheduledReadError.message);
  const rowB = scheduledRows?.find(row => (row.title as Record<string, unknown>).ar === titleB);
  if (!rowB?.starts_at || new Date(rowB.starts_at) <= new Date()) throw new Error("Future banner schedule was not persisted.");
  uploadedUrls.add(rowB.image_desktop);

  await page.goto("/store");
  let section = page.getByRole("region", { name: "عروض المتجر" });
  await expect(section).toBeVisible();
  await expectCarouselImageLoaded(section);
  await expect(section.getByRole("button", { name: "الشريحة 1" })).toHaveCount(0);

  await page.goto("/admin/banners");
  const articleB = page.locator("article").filter({ hasText: titleB });
  const editB = articleB.locator("form").nth(1);
  await editB.locator('input[name="title"]').fill(`${titleB}-active`);
  await editB.locator('input[name="display_duration_seconds"]').fill("5");
  await editB.locator('input[name="starts_at"]').fill("");
  await editB.locator('input[name="ends_at"]').fill("");
  await editB.getByRole("button", { name: "حفظ التعديلات" }).click();
  await expect(page.getByText(`${titleB}-active`, { exact: true })).toBeVisible();
  testTitles.push(`${titleB}-active`);

  const activeArticleB = page.locator("article").filter({ hasText: `${titleB}-active` });
  await activeArticleB.getByRole("button", { name: "تحريك للأعلى" }).click();
  const orderForm = page.locator('form').filter({ has: page.locator('input[name="banner_ids"]') });
  const submittedOrder = JSON.parse(await orderForm.locator('input[name="banner_ids"]').inputValue()) as string[];
  expect(submittedOrder[0]).toBe(rowB.id);
  await orderForm.getByRole("button", { name: "حفظ الترتيب" }).click();
  await expect(page).toHaveURL(/ordered=1/, { timeout: 10_000 });
  const { data: ordered } = await admin.from("banners").select("id,title,sort_order,display_duration_seconds,starts_at,ends_at,image_desktop,image_mobile").order("sort_order");
  const rows = (ordered ?? []).filter(row => testTitles.includes(String((row.title as Record<string, unknown>).ar ?? "")));
  expect(rows[0]?.title).toMatchObject({ ar: `${titleB}-active` });
  expect(rows[0]?.display_duration_seconds).toBe(5);
  expect(rows[0]?.starts_at).toBeNull();
  expect(rows[0]?.ends_at).toBeNull();
  for (const row of rows) { uploadedUrls.add(row.image_desktop); if (row.image_mobile) uploadedUrls.add(row.image_mobile); }

  await page.goto("/store");
  section = page.getByRole("region", { name: "عروض المتجر" });
  const dots = section.getByRole("button", { name: /^الشريحة [12]$/ });
  await expect(dots).toHaveCount(2);
  await dots.nth(1).click();
  await expectCarouselImageLoaded(section);
  const mobileSource = section.locator('picture source[media="(max-width: 639px)"]');
  if (testInfo.project.name === "mobile-chromium") await expect(mobileSource).toHaveCount(1);
  const optimizedURL = await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc);
  expect(optimizedURL).toContain("/_next/image?");
  const optimizedResponse = await page.request.get(optimizedURL, { headers: { accept: "image/avif,image/webp,*/*" } });
  expect(optimizedResponse.ok()).toBe(true);
  expect(optimizedResponse.headers()["content-type"]).toContain("image/webp");
  expect(optimizedResponse.headers()["cache-control"]).toMatch(/max-age=/);
  const optimizedMetadata = await sharp(await optimizedResponse.body()).metadata();
  expect(optimizedMetadata.format).toBe("webp");

  await page.mouse.move(0, 0);
  const before = await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc);
  await expect.poll(() => section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc), { timeout: 8_000, intervals: [250, 500, 1000] }).not.toBe(before);
  await expectCarouselImageLoaded(section);

  const fiveSecondSlide = await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc);
  await page.waitForTimeout(3_500);
  expect(await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc)).toBe(fiveSecondSlide);
  await expect.poll(() => section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc), { timeout: 3_000, intervals: [250, 500] }).not.toBe(fiveSecondSlide);
  await expectCarouselImageLoaded(section);

  const pausedSrc = await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc);
  await section.hover();
  await page.waitForTimeout(3_500);
  expect(await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc)).toBe(pausedSrc);

  const pause = section.getByRole("button", { name: "إيقاف التبديل التلقائي" });
  await pause.click();
  await page.waitForTimeout(3_500);
  expect(await section.locator("picture img").evaluate(node => (node as HTMLImageElement).currentSrc)).toBe(pausedSrc);

  await page.goto("/admin/banners");
  const articleA = page.locator("article").filter({ hasText: titleA });
  page.once("dialog", dialog => dialog.accept());
  await articleA.locator('button[name="banner_action"][value="delete"]').click();
  await expect(page).toHaveURL(/deleted=1/);
  await expect(page.getByText(titleA, { exact: true })).toHaveCount(0);
  const { data: deletedRow } = await admin.from("banners").select("id").eq("title->>ar", titleA).maybeSingle();
  expect(deletedRow).toBeNull();
  const pathA = storagePath([...uploadedUrls].find(url => url.includes("admin/banners")) ?? "");
  if (!pathA) throw new Error("Could not determine a test banner storage path.");
  const retainedImage = await admin.storage.from("store-media").download(pathA);
  expect(retainedImage.error).toBeNull();

  await page.goto("/store");
  section = page.getByRole("region", { name: "عروض المتجر" });
  await expect(section.getByRole("button", { name: /^الشريحة 1$/ })).toHaveCount(0);
  await expectCarouselImageLoaded(section);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);

  await testInfo.attach(`banner-${browserName}-viewport`, { body: JSON.stringify(page.viewportSize()), contentType: "application/json" });
});









