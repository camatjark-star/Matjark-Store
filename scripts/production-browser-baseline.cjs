const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const targetUrl = process.env.MATJARK_BROWSER_URL || "https://matjark.store/store";
const cycles = Number(process.env.MATJARK_BROWSER_CYCLES || 20);
const modes = [
  { name: "desktop", viewport: { width: 1440, height: 900 } },
  { name: "mobile", viewport: { width: 390, height: 844 } },
];

function percentile(values, fraction) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1))];
}

function summaryFor(values) {
  return {
    p50: percentile(values, 0.50),
    p75: percentile(values, 0.75),
    p95: percentile(values, 0.95),
    values,
  };
}

async function waitForVisible(page, selector, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const visible = await page.locator(selector).first().isVisible().catch(() => false);
    if (visible) return Date.now() - start;
    await page.waitForTimeout(100);
  }
  return null;
}

async function waitForTextSection(page, text, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const visible = await page.evaluate((headingText) => {
      const heading = [...document.querySelectorAll("h2")].find((item) => item.textContent?.trim() === headingText);
      const section = heading?.closest("section");
      if (!section) return false;
      const rect = section.getBoundingElement?.() || section.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }, text).catch(() => false);
    if (visible) return Date.now() - start;
    await page.waitForTimeout(100);
  }
  return null;
}

async function imageDetails(page, selector) {
  return page.evaluate(async (cssSelector) => {
    const img = document.querySelector(cssSelector);
    if (!(img instanceof HTMLImageElement)) return null;
    let decoded = null;
    const decodeStarted = performance.now();
    if (img.complete && img.naturalWidth > 0) {
      try {
        await img.decode();
        decoded = performance.now() - decodeStarted;
      } catch {
        decoded = null;
      }
    }
    const rect = img.getBoundingClientRect();
    return {
      src: img.getAttribute("src"),
      currentSrc: img.currentSrc,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      loaded: img.complete && img.naturalWidth > 0,
      visible: rect.width > 0 && rect.height > 0,
      decoded,
    };
  }, selector);
}

async function measureVisit(browser, mode, cacheState, sharedContext = null) {
  const context = sharedContext || await browser.newContext({
    viewport: mode.viewport,
    locale: "ar-EG",
  });
  if (!sharedContext) {
    await context.addInitScript(() => {
      window.__matjarkLcp = null;
      window.__matjarkLcpObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__matjarkLcp = entry.startTime;
      });
      window.__matjarkLcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
    });
  }
  const page = await context.newPage();
  const requests = [];
  const consoleErrors = [];
  const pageErrors = [];

  page.on("request", (request) => {
    requests.push({
      url: request.url(),
      method: request.method(),
      resourceType: request.resourceType(),
      startedAt: Date.now(),
    });
  });
  page.on("response", (response) => {
    const request = [...requests].reverse().find((item) => item.url === response.url());
    if (!request) return;
    request.status = response.status();
    request.contentType = response.headers()["content-type"] || null;
    request.endedAt = Date.now();
    request.durationMs = request.endedAt - request.startedAt;
  });
  page.on("requestfailed", (request) => {
    const item = [...requests].reverse().find((entry) => entry.url === request.url());
    if (!item) return;
    item.failed = request.failure()?.errorText || "failed";
    item.endedAt = Date.now();
    item.durationMs = item.endedAt - item.startedAt;
  });
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) {
      consoleErrors.push({ type: message.type(), text: message.text() });
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const startedAt = Date.now();
  let navigationError = null;
  let responseStatus = null;
  try {
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    responseStatus = response?.status() ?? null;
  } catch (error) {
    navigationError = error instanceof Error ? error.message : String(error);
  }

  let timing = null;
  if (!navigationError) {
    timing = await page.evaluate(() => {
      const navigation = performance.getEntriesByType("navigation")[0];
      const paints = performance.getEntriesByType("paint");
      return {
        domContentLoadedMs: navigation ? navigation.domContentLoadedEventEnd : null,
        loadMs: navigation ? navigation.loadEventEnd : null,
        ttfbMs: navigation ? navigation.responseStart - navigation.requestStart : null,
        fcpMs: paints.find((entry) => entry.name === "first-contentful-paint")?.startTime ?? null,
        documentDurationMs: navigation ? navigation.duration : null,
      };
    });
  }

  let lcp = null;
  if (!navigationError) {
    lcp = await page.evaluate(() => new Promise((resolve) => {
      const read = () => window.__matjarkLcp ?? null;
      setTimeout(() => resolve(read()), 3000);
    }));
  }

  const visible = navigationError ? null : {
    banner: await waitForVisible(page, '[aria-label="عروض المتجر"]', 30000),
    bannerImage: await waitForVisible(page, '[aria-label="عروض المتجر"] img', 30000),
    categories: await waitForTextSection(page, "تسوق حسب القسم", 30000),
    featured: await waitForTextSection(page, "منتجات مميزة", 30000),
    popular: await waitForTextSection(page, "الأكثر مبيعاً", 30000),
    latest: await waitForTextSection(page, "وصل حديثاً", 30000),
    discounts: await waitForTextSection(page, "عروض وخصومات", 30000),
    firstProduct: await waitForVisible(page, 'article a[href^="/products/"]', 30000),
    firstProductImage: await waitForVisible(page, 'article a[href^="/products/"] img', 30000),
  };

  const bannerImage = navigationError ? null : await imageDetails(page, '[aria-label="عروض المتجر"] img');
  const firstProductImage = navigationError ? null : await imageDetails(page, 'article a[href^="/products/"] img');

  await page.waitForTimeout(2000);
  await page.close();
  if (!sharedContext) await context.close();

  return {
    mode: mode.name,
    cacheState,
    testExecutionDurationMs: Date.now() - startedAt,
    navigationError,
    responseStatus,
    timing,
    lcp,
    visible,
    bannerImage,
    firstProductImage,
    consoleErrors,
    pageErrors,
    requests,
  };
}

async function waitForTextSection(page, text, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await page.evaluate((headingText) => {
      const heading = [...document.querySelectorAll("h2")].find((item) => item.textContent?.trim() === headingText);
      const section = heading?.closest("section");
      if (!section) return false;
      const rect = section.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }, text).catch(() => false);
    if (result) return Date.now() - start;
    await page.waitForTimeout(100);
  }
  return null;
}

async function imageDetails(page, selector) {
  return page.evaluate(async (cssSelector) => {
    const img = document.querySelector(cssSelector);
    if (!(img instanceof HTMLImageElement)) return null;
    let decoded = null;
    const decodeStarted = performance.now();
    if (img.complete && img.naturalWidth > 0) {
      try {
        await img.decode();
        decoded = performance.now() - decodeStarted;
      } catch {
        decoded = null;
      }
    }
    const rect = img.getBoundingClientRect();
    return {
      src: img.getAttribute("src"),
      currentSrc: img.currentSrc,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      loaded: img.complete && img.naturalWidth > 0,
      visible: rect.width > 0 && rect.height > 0,
      decoded,
    };
  }, selector);
}

(async () => {
  const candidates = [
    path.join(os.homedir(), "AppData", "Local", "ms-playwright", "chromium_headless_shell-1255", "chrome-headless-shell-win64", "chrome-headless-shell.exe"),
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  ].filter(Boolean);
  const executablePath = candidates.find((candidate) => fs.existsSync(candidate));
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const runs = [];

  for (const mode of modes) {
    for (let index = 0; index < cycles; index++) runs.push(await measureVisit(browser, mode, "cold"));
    const warmContext = await browser.newContext({ viewport: mode.viewport, locale: "ar-EG" });
    await warmContext.addInitScript(() => {
      window.__matjarkLcp = null;
      window.__matjarkLcpObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__matjarkLcp = entry.startTime;
      });
      window.__matjarkLcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
    });
    for (let index = 0; index < cycles; index++) {
      runs.push(await measureVisit(browser, mode, "warm", warmContext));
    }
    await warmContext.close();
  }

  await browser.close();

  const successful = runs.filter((run) => !run.navigationError);
  const failed = runs.filter((run) => run.navigationError);
  const summary = {};
  for (const mode of modes) {
    for (const cacheState of ["cold", "warm"]) {
      const runsForGroup = successful.filter((run) => run.mode === mode.name && run.cacheState === cacheState);
      const fields = {
        testExecutionDurationMs: runsForGroup.map((run) => run.testExecutionDurationMs),
        ttfbMs: runsForGroup.map((run) => run.timing?.ttfbMs),
        domContentLoadedMs: runsForGroup.map((run) => run.timing?.domContentLoadedMs),
        fcpMs: runsForGroup.map((run) => run.timing?.fcpMs),
        lcp: runsForGroup.map((run) => run.lcp),
        banner: runsForGroup.map((run) => run.visible?.banner),
        bannerImage: runsForGroup.map((run) => run.visible?.bannerImage),
        categories: runsForGroup.map((run) => run.visible?.categories),
        featured: runsForGroup.map((run) => run.visible?.featured),
        popular: runsForGroup.map((run) => run.visible?.popular),
        latest: runsForGroup.map((run) => run.visible?.latest),
        discounts: runsForGroup.map((run) => run.visible?.discounts),
        firstProduct: runsForGroup.map((run) => run.visible?.firstProduct),
        firstProductImage: runsForGroup.map((run) => run.visible?.firstProductImage),
      };
      const key = `${mode.name}_${cacheState}`;
      summary[key] = {};
      for (const [field, values] of Object.entries(fields)) {
        summary[key][field] = {
          p50: percentile(values, 0.50),
          p75: percentile(values, 0.75),
          p95: percentile(values, 0.95),
          values,
        };
      }
    }
  }

  const outputDir = path.join(process.cwd(), "test-results", "external-browser");
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, "baseline.json"), JSON.stringify({
    targetUrl,
    cycles,
    successfulCount: successful.length,
    failedCount: failed.length,
    summary,
    failed,
    runs,
  }, null, 2));
  const markdown = [`# MATJARK Browser Baseline`, "", `- Target: ${targetUrl}`, `- Successful: ${successful.length}`, `- Failed: ${failed.length}`, "", "## Summary"];
  for (const [key, metrics] of Object.entries(summary)) {
    markdown.push(`### ${key}`);
    for (const [metric, data] of Object.entries(metrics)) {
      markdown.push(`- ${metric}: P50=${data.p50 ?? "n/a"}, P75=${data.p75 ?? "n/a"}, P95=${data.p95 ?? "n/a"}`);
    }
    markdown.push("");
  }
  fs.writeFileSync(path.join(outputDir, "analysis.md"), markdown.join("\n"));
  console.log(JSON.stringify({
    successfulCount: successful.length,
    failedCount: failed.length,
    summary,
    outputFile: path.join(outputDir, "baseline.json"),
    analysisFile: path.join(outputDir, "analysis.md"),
  }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
