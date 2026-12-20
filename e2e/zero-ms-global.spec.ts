import { expect, test } from "@playwright/test";

test("store interactions have no CSS execution delays", async ({ page }) => {
  await page.goto("/store", { waitUntil: "domcontentloaded" });

  const delays = await page.locator("button, a, input, select, textarea").evaluateAll((elements) =>
    elements
      .filter((element) => !(element instanceof Element && (element.closest("[data-nextjs-dev-tools-button='true'], [id^='next-'], [data-issues], [data-nextjs-toast]"))))
      .slice(0, 120).map((element) => {
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        id: element.id,
        className: typeof element.className === "string" ? element.className : "",
        outerHTML: element.outerHTML.slice(0, 240),
        transitionDuration: style.transitionDuration,
        transitionDelay: style.transitionDelay,
        animationDuration: style.animationDuration,
        animationDelay: style.animationDelay,
      };
    }),
  );

  for (const delay of delays) {
    expect(delay.transitionDuration, `${delay.tag}.${delay.className} ${delay.outerHTML}`).toBe("0s");
    expect(delay.transitionDelay).toBe("0s");
    expect(delay.animationDuration).toBe("0s");
    expect(delay.animationDelay).toBe("0s");
  }
});

test("store category navigation initiates immediately", async ({ page }) => {
  await page.goto("/store", { waitUntil: "domcontentloaded" });
  const link = page.getByRole("link", { name: "الأقسام" }).first();
  await expect(link).toBeVisible();
  const started = await page.evaluate(() => performance.now());
  await link.click();
  await expect(page).toHaveURL(/\/categories/);
  const completed = await page.evaluate(() => performance.now());
  expect(completed - started).toBeLessThan(10_000);
});
