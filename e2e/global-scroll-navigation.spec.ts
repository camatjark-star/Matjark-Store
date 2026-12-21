import { expect, test } from "@playwright/test";

test("new route opens at the top on desktop", async ({ page }) => {
  await page.goto("/store", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.scrollTo(0, 500));
  const previousScrollY = await page.evaluate(() => window.scrollY);

  await page.getByRole("link", { name: "الأقسام" }).first().click();
  await expect(page).toHaveURL(/\/categories/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

  const navigation = await page.evaluate(() => ({
    pathname: location.pathname,
    scrollY: window.scrollY,
    documentScrollTop: document.documentElement.scrollTop,
  }));
  expect(previousScrollY).toBeGreaterThanOrEqual(0);
  expect(navigation.scrollY).toBe(0);
  expect(navigation.documentScrollTop).toBe(0);
});

test("new route opens at the top on mobile", async ({ page }) => {
  await page.goto("/store", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.scrollTo(0, 500));

  const bottomNavCategories = page.locator(".storefront-mobile-nav").getByRole("link", { name: "الأقسام" });
  if (await bottomNavCategories.isVisible()) {
    await bottomNavCategories.click();
  } else {
    await page.getByRole("link", { name: "الأقسام" }).first().click();
  }

  await expect(page).toHaveURL(/\/categories/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("new route resets document horizontal overflow", async ({ page }) => {
  await page.goto("/store", { waitUntil: "commit" });
  await page.waitForFunction(() => {
    const categoriesLink = document.querySelector('a[href="/categories"]');
    return Boolean(categoriesLink && Object.keys(categoriesLink).some((key) => key.startsWith("__reactProps$")));
  }, null, { timeout: 30_000 });
  const source = await page.evaluate(() => {
    const width = `${Math.max(window.innerWidth * 2, 1_600)}px`;
    document.documentElement.style.width = width;
    document.body.style.width = width;
    window.scrollTo({ left: -Math.floor(window.innerWidth / 2), top: 500, behavior: "instant" });
    return {
      scrollX: window.scrollX,
      maxScrollX: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

  expect(source.maxScrollX).toBeGreaterThan(0);
  expect(source.scrollX).toBeLessThan(0);

  await page.getByRole("link", { name: "الأقسام" }).first().click();
  await expect(page).toHaveURL(/\/categories/);
  await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(0);
});

test("same-path data refresh does not reset scroll", async ({ page }) => {
  await page.goto("/store", { waitUntil: "domcontentloaded" });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > 600) {
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => window.dispatchEvent(new Event("matjark:pull-refresh")));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
  }
});
