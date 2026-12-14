import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const baseURL = process.env.MATJARK_THEME_AUDIT_URL || "http://127.0.0.1:3112";
const parsed = new URL(baseURL);
if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
  throw new Error("Theme audit only accepts loopback hosts.");
}

const routes = [
  "/", "/store", "/products", "/categories", "/search", "/stores",
  "/used-market", "/login", "/register", "/forgot-password",
  "/become-merchant", "/cart", "/checkout", "/notifications",
  "/favorites", "/account", "/orders", "/merchant", "/admin",
];
const results = [];
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const screenshotDir = join(tmpdir(), "matjark-theme-audit");
  await mkdir(screenshotDir, { recursive: true });

  for (const viewport of [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const theme of ["light", "dark"]) {
    await context.addCookies([{ name: "matjark-theme", value: theme, domain: parsed.hostname, path: "/", sameSite: "Lax" }]);
    for (const route of routes) {
      pageErrors.length = 0;
      let navigationError = null;
      try {
        await page.goto(new URL(route, baseURL).href, { waitUntil: "networkidle", timeout: 25_000 });
      } catch (error) {
        navigationError = error instanceof Error ? error.message : String(error);
      }
      const pageState = await page.evaluate(() => {
        const visible = element => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0;
        };
        const textElements = [...document.querySelectorAll("body *")].filter(element => visible(element) && (element.textContent?.trim().length ?? 0) > 0);
        const unreadable = textElements.filter(element => {
          const color = getComputedStyle(element).color;
          return color === "transparent" || color === "rgba(0, 0, 0, 0)";
        }).slice(0, 10).map(element => ({ tag: element.tagName, text: element.textContent?.trim().slice(0, 80) }));
        const brokenImages = [...document.images].filter(image => image.complete && image.naturalWidth === 0).map(image => image.currentSrc || image.src);
        return {
          title: document.title,
          theme: document.documentElement.dataset.theme,
          viewportWidth: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          horizontalOverflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          unreadable,
          brokenImages,
        };
      });
      results.push({ viewport: viewport.name, theme, route, finalURL: page.url(), navigationError, pageErrors: [...pageErrors], ...pageState });
      if (route === "/" || route === "/store") await page.screenshot({ path: join(screenshotDir, `${route.slice(1) || "home"}-${viewport.name}-${theme}.png`), fullPage: true });
      }
    }
  }
  const output = join(screenshotDir, "results.json");
  await writeFile(output, JSON.stringify({ baseURL, routes, results }, null, 2));
  const failures = results.filter(result => result.navigationError || result.pageErrors.length || result.horizontalOverflow > 2 || result.brokenImages.length || result.unreadable.length);
  console.log(JSON.stringify({ checked: results.length, routes: routes.length, viewports: 2, themes: 2, failures: failures.map(({ viewport, theme, route, finalURL, navigationError, pageErrors, horizontalOverflow, brokenImages, unreadable }) => ({ viewport, theme, route, finalURL, navigationError, pageErrors, horizontalOverflow, brokenImages, unreadable })), screenshots: screenshotDir, resultFile: output }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}


