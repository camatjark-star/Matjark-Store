import { expect, test } from "@playwright/test";

test("20 cold/warm route cycles record navigation and JavaScript state", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  for (let cycle = 0; cycle < 20; cycle += 1) {
    await page.goto(cycle % 2 === 0 ? "/store" : "/categories", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(cycle % 2 === 0 ? /\/store/ : /\/categories/);

    const timing = await page.evaluate(() => {
      const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      return entry ? {
        domInteractive: entry.domInteractive,
        domComplete: entry.domComplete,
        loadEventEnd: entry.loadEventEnd,
        type: entry.type,
      } : null;
    });
    expect(timing).not.toBeNull();
  }

  const severe = consoleErrors.filter((message) =>
    !message.includes("Failed to load homepage banners") &&
    !message.includes("ECONNREFUSED") &&
    !message.includes("destination stream errored"),
  );
  expect(severe).toEqual([]);
});
