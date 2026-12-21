import { chromium } from "playwright";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const localRun = process.env.MATJARK_RUN_LOCAL_E2E === "1";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabasePort = process.env.MATJARK_LOCAL_SUPABASE_PORT || "54321";
const baseUrl = process.env.MATJARK_PERF_BASE_URL || "";
const mode = process.env.MATJARK_PERF_MODE || "";
if (!localRun) throw new Error("Performance sampling requires MATJARK_RUN_LOCAL_E2E=1 and an isolated local backend.");
const database = new URL(supabaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(database.hostname) || database.port !== supabasePort) {
  throw new Error(`Refusing performance run without the isolated Supabase API on localhost:${supabasePort}.`);
}
if (!baseUrl) throw new Error("Set MATJARK_PERF_BASE_URL to a local Matjark server URL.");
const site = new URL(baseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(site.hostname)) throw new Error("Performance audit only visits a localhost Matjark server.");
if (!new Set(["development", "production-build"]).has(mode)) throw new Error("Set MATJARK_PERF_MODE to development or production-build.");

const defaultRoutes = [
  "/", "/categories", "/categories/replace-with-local-fixture", "/stores", "/stores/replace-with-local-fixture",
  "/used-market", "/products", "/products/replace-with-local-fixture", "/cart", "/checkout",
  "/account/orders", "/account/orders/replace-with-local-fixture", "/orders/replace-with-local-fixture",
  "/merchant", "/merchant/products", "/merchant/products/replace-with-local-fixture/edit",
  "/merchant/orders", "/merchant/orders/replace-with-local-fixture",
  "/admin", "/admin/products", "/admin/products/replace-with-local-fixture/edit",
  "/admin/orders", "/admin/orders/replace-with-local-fixture", "/account/support", "/admin/support",
];
const routes = process.env.MATJARK_PERF_ROUTES ? JSON.parse(process.env.MATJARK_PERF_ROUTES) : defaultRoutes;
if (!Array.isArray(routes) || routes.some((route) => typeof route !== "string" || !route.startsWith("/") || route.startsWith("//") || route.includes("?") || route.includes("#"))) {
  throw new Error("MATJARK_PERF_ROUTES must be a JSON array of same-origin absolute paths.");
}

const storageState = process.env.MATJARK_PERF_STORAGE_STATE || undefined;
const devices = [
  { name: "desktop", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
];
const browser = await chromium.launch({ headless: true });
const results = [];

function categorize(url) {
  const pathname = url.pathname;
  return /\/auth\/v1\//.test(pathname) ? "Supabase Auth"
    : /\/rest\/v1\/rpc\//.test(pathname) ? "Supabase RPC"
      : /\/rest\/v1\//.test(pathname) ? "Supabase REST"
        : /\/storage\/v1\//.test(pathname) ? "Supabase Storage"
          : url.hostname.includes("google-analytics") || url.hostname.includes("googletagmanager") || /\/collect(?:\?|$)/.test(url.href) ? "Analytics"
            : url.searchParams.has("_rsc") ? "Next.js RSC"
              : pathname.startsWith("/_next/static/") ? (pathname.endsWith(".js") ? "JavaScript" : "Next.js static")
                : pathname.endsWith(".webmanifest") ? "Manifest"
                  : /\.(?:png|jpe?g|webp|avif|svg|ico)$/i.test(pathname) ? "Image/static asset"
                    : pathname.startsWith("/api/") ? "Application API"
                      : "Document/other";
}

async function sampleRoute(path, device) {
  const context = await browser.newContext({ ...device, ...(storageState ? { storageState } : {}) });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const initiators = new Map();
  const requestStarted = new Map();
  const networkRows = new Map();
  await cdp.send("Network.enable");
  cdp.on("Network.requestWillBeSent", (event) => {
    const url = new URL(event.request.url);
    initiators.set(event.requestId, event.initiator?.type ?? null);
    requestStarted.set(event.requestId, event.timestamp);
    networkRows.set(event.requestId, {
      url: `${url.pathname}${[...url.searchParams.keys()].map((key) => `${encodeURIComponent(key)}=<redacted>`).join("&") ? `?${[...url.searchParams.keys()].map((key) => `${encodeURIComponent(key)}=<redacted>`).join("&")}` : ""}`,
      status: null,
      resourceType: categorize(url),
      initiator: event.initiator?.type ?? null,
      encodedBytes: null,
      durationMs: null,
      serverTiming: null,
    });
  });
  cdp.on("Network.responseReceived", (event) => {
    const previous = networkRows.get(event.requestId) ?? {};
    networkRows.set(event.requestId, {
      ...previous,
      status: event.response.status,
      initiator: initiators.get(event.requestId) ?? null,
      responseHeadersMs: requestStarted.has(event.requestId) ? Number(((event.timestamp - requestStarted.get(event.requestId)) * 1_000).toFixed(1)) : null,
      serverTiming: event.response.headers["server-timing"] ?? null,
    });
  });
  cdp.on("Network.loadingFinished", (event) => {
    const row = networkRows.get(event.requestId);
    if (!row) return;
    networkRows.set(event.requestId, {
      ...row,
      encodedBytes: event.encodedDataLength ?? null,
      durationMs: requestStarted.has(event.requestId) ? Number(((event.timestamp - requestStarted.get(event.requestId)) * 1_000).toFixed(1)) : null,
    });
  });
  cdp.on("Network.loadingFailed", (event) => {
    const row = networkRows.get(event.requestId);
    if (!row) return;
    networkRows.set(event.requestId, {
      ...row,
      durationMs: requestStarted.has(event.requestId) ? Number(((event.timestamp - requestStarted.get(event.requestId)) * 1_000).toFixed(1)) : null,
      failure: event.errorText,
    });
  });
  await page.addInitScript(() => {
    const state = { lcp: null, cls: 0, inp: null };
    Object.defineProperty(window, "__matjarkVitals", { value: state, configurable: false });
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        if (entries.length) state.lcp = entries.at(-1).startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) state.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    } catch { /* Unsupported Web Vitals APIs remain null in the sample. */ }
  });

  async function runPhase(phase) {
    networkRows.clear();
    initiators.clear();
    const started = performance.now();
    let finalUrl = null;
    let navigationError = null;
    try {
      const response = await page.goto(new URL(path, site).href, { waitUntil: "load", timeout: 45_000 });
      finalUrl = response?.url() ?? page.url();
    } catch (error) {
      navigationError = error instanceof Error ? error.message : "navigation_failed";
      finalUrl = page.url();
    }
    const browserMetrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const resources = performance.getEntriesByType("resource");
      const state = window.__matjarkVitals;
      return {
        ttfbMs: nav ? Number(nav.responseStart.toFixed(1)) : null,
        domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(1)) : null,
        loadMs: nav ? Number(nav.loadEventEnd.toFixed(1)) : null,
        transferredBytes: resources.reduce((sum, entry) => sum + (entry.transferSize || 0), nav?.transferSize || 0),
        resourceCount: resources.length + (nav ? 1 : 0),
        lcpMs: state?.lcp === null || state?.lcp === undefined ? null : Number(state.lcp.toFixed(1)),
        cls: state ? Number(state.cls.toFixed(4)) : null,
        inpMs: state?.inp ?? null,
      };
    });
    results.push({ path, device: device.name, phase, mode, finalUrl: finalUrl ? new URL(finalUrl).pathname : null, navigationError, totalMs: Number((performance.now() - started).toFixed(1)), ...browserMetrics, responses: [...networkRows.values()] });
  }

  try {
    await runPhase("cold");
    await runPhase("warm");
  } finally {
    await context.close();
  }
}

try {
  for (const device of devices) for (const path of routes) await sampleRoute(path, device);
} finally {
  await browser.close();
}

process.stdout.write(`${JSON.stringify({ mode, baseUrl: site.origin, sampledAt: new Date().toISOString(), durationNote: "Per-request duration runs from request start through response-body completion; responseHeadersMs is the separate time to response headers.", coldWarmNote: "Cold means the first browser navigation in a fresh context; it does not clear or restart server, database, or filesystem caches.", inpNote: "INP is null in this navigation-only pass; real INP needs a separately defined and repeated user interaction with Web Vitals attribution.", serverTimingNote: "Proxy/Auth/application durations require Server-Timing or matching server diagnostic logs.", results }, null, 2)}\n`);
