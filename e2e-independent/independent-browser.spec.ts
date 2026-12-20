import { expect, test } from "@playwright/test";

test("independent button and CSS response", async ({ page }) => {
  await page.goto("/");
  const button = page.locator("#push");
  await expect(button).toBeVisible();
  const timing = await button.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.transitionDuration, style.transitionDelay, style.animationDuration, style.animationDelay];
  });
  expect(timing).toEqual(["0s", "0s", "0s", "0s"]);
});

test("independent forward and hash navigation scroll", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.locator("#hash-link").click();
  await expect(page).toHaveURL(/#section$/);
  await page.goto("/page-2");
  await expect(page).toHaveURL(/\/page-2$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("independent back forward restoration", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => scrollTo(0, 1200));
  await page.goto("/page-2");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/page-2$/);
});

test("independent same path state keeps scroll", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => scrollTo(0, 800));
  await page.evaluate(() => history.pushState({}, "", "/?same=1"));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(800);
});
