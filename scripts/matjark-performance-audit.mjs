import { chromium } from "playwright";
import nextEnv from "@next/env";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

async function discoverAppRoutes(directory, segments = [], found = { staticRoutes: [], dynamicTemplates: [] }) {
  const entries = await readdir(directory, { withFileTypes: true });
  const hasPage = entries.some((entry) => entry.isFile() && /^page\.(?:tsx?|jsx?)$/.test(entry.name));
  if (hasPage) {
    const routeSegments = segments.filter((segment) => !segment.startsWith("(") || !segment.endsWith(")"));
    const route = routeSegments.length ? `/${routeSegments.join("/")}` : "/";
    if (segments.some((segment) => /^\[.*\]$/.test(segment))) found.dynamicTemplates.push(route);
    else found.staticRoutes.push(route);
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith("_") || entry.name.startsWith("@")) continue;
    await discoverAppRoutes(path.join(directory, entry.name), [...segments, entry.name], found);
  }
  return found;
}

const discoveredRoutes = await discoverAppRoutes(fileURLToPath(new URL("../src/app/", import.meta.url)));
const explicitRoutes = process.env.MATJARK_PERF_ROUTES ? JSON.parse(process.env.MATJARK_PERF_ROUTES) : [];
if (!Array.isArray(explicitRoutes) || explicitRoutes.some((route) => typeof route !== "string" || !route.startsWith("/") || route.startsWith("//") || route.includes("?") || route.includes("#"))) {
  throw new Error("MATJARK_PERF_ROUTES must be a JSON array of same-origin absolute paths.");
}
const routePrefixes = process.env.MATJARK_PERF_ROUTE_PREFIXES ? JSON.parse(process.env.MATJARK_PERF_ROUTE_PREFIXES) : [];
if (!Array.isArray(routePrefixes) || routePrefixes.some((route) => typeof route !== "string" || !route.startsWith("/") || route.startsWith("//"))) {
  throw new Error("MATJARK_PERF_ROUTE_PREFIXES must be a JSON array of same-origin path prefixes.");
}
const allRoutes = [...new Set([...discoveredRoutes.staticRoutes, ...explicitRoutes])].sort();
const routes = routePrefixes.length
  ? allRoutes.filter((route) => routePrefixes.some((prefix) => route === prefix || route.startsWith(`${prefix.replace(/\/$/, "")}/`)))
  : allRoutes;
if (!routes.length) throw new Error("The route filter selected no application pages.");
const repetitions = Number(process.env.MATJARK_PERF_REPETITIONS || 3);
if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 25) throw new Error("MATJARK_PERF_REPETITIONS must be an integer from 1 to 25.");
const readySelectors = process.env.MATJARK_PERF_READY_SELECTORS ? JSON.parse(process.env.MATJARK_PERF_READY_SELECTORS) : {};
if (!readySelectors || typeof readySelectors !== "object" || Array.isArray(readySelectors) || Object.values(readySelectors).some((selector) => typeof selector !== "string" || !selector.trim())) {
  throw new Error("MATJARK_PERF_READY_SELECTORS must be a JSON object mapping route paths to visible, data-backed CSS selectors.");
}
const interactionSelectors = process.env.MATJARK_PERF_INTERACTION_SELECTORS ? JSON.parse(process.env.MATJARK_PERF_INTERACTION_SELECTORS) : {};
if (!interactionSelectors || typeof interactionSelectors !== "object" || Array.isArray(interactionSelectors) || Object.values(interactionSelectors).some((selector) => typeof selector !== "string" || !selector.trim())) {
  throw new Error("MATJARK_PERF_INTERACTION_SELECTORS must be a JSON object mapping route paths to safe, non-mutating interaction selectors.");
}

const storageState = process.env.MATJARK_PERF_STORAGE_STATE || undefined;
const devices = [
  { name: "desktop", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
];
const browser = await chromium.launch({ headless: true });
const results = [];

function quantile(values, probability) {
  const sorted = values.filter(Number.isFinite).sort((left, right) => left - right);
  if (!sorted.length) return null;
  return sorted[Math.max(0, Math.ceil(probability * sorted.length) - 1)];
}

function metricSummary(rows, key) {
  const values = rows.map((row) => row[key]).filter(Number.isFinite);
  return {
    sampleCount: values.length,
    p50: values.length >= 3 ? Number(quantile(values, 0.5).toFixed(1)) : null,
    p95: values.length >= 20 ? Number(quantile(values, 0.95).toFixed(1)) : null,
    note: values.length < 20 ? "P95 omitted: fewer than 20 successful samples." : null,
  };
}

function summarizeResults(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.path, row.device, row.phase, row.outcome]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, group]) => {
    const [path, device, phase, outcome] = JSON.parse(key);
    const successfulRows = outcome === "loaded" ? group : [];
    return {
      path,
      device,
      phase,
      outcome,
      sampleCount: group.length,
      metrics: Object.fromEntries(["ttfbMs", "navigationDurationMs", "domContentLoadedMs", "loadMs", "contentReadyMs", "lcpMs", "inpMs", "cls"].map((metric) => [metric, metricSummary(successfulRows, metric)])),
    };
  });
}

function summarizeNetwork(rows) {
  const groups = new Map();
  for (const row of rows) {
    const group = groups.get(row.resourceType) ?? { requestCount: 0, failedCount: 0, completedCount: 0, totalDurationMs: 0, transferredBytes: 0 };
    group.requestCount += 1;
    if (row.failure || (Number.isFinite(row.status) && row.status >= 400)) group.failedCount += 1;
    if (Number.isFinite(row.durationMs)) {
      group.completedCount += 1;
      group.totalDurationMs += row.durationMs;
    }
    if (Number.isFinite(row.encodedBytes)) group.transferredBytes += row.encodedBytes;
    groups.set(row.resourceType, group);
  }
  return Object.fromEntries([...groups.entries()].map(([name, group]) => [name, {
    ...group,
    totalDurationMs: Number(group.totalDurationMs.toFixed(1)),
  }]));
}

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

async function sampleRoute(path, device, repetition) {
  const context = await browser.newContext({ ...device, ...(storageState ? { storageState } : {}) });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const initiators = new Map();
  const requestStarted = new Map();
  const networkRows = new Map();
  await cdp.send("Network.enable");
  cdp.on("Network.requestWillBeSent", (event) => {
    const url = new URL(event.request.url);
    const safePath = url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ":id");
    initiators.set(event.requestId, event.initiator?.type ?? null);
    requestStarted.set(event.requestId, event.timestamp);
    networkRows.set(event.requestId, {
      url: `${safePath}${[...url.searchParams.keys()].map((key) => `${encodeURIComponent(key)}=<redacted>`).join("&") ? `?${[...url.searchParams.keys()].map((key) => `${encodeURIComponent(key)}=<redacted>`).join("&")}` : ""}`,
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
    const state = { lcp: null, cls: 0, inp: null, interactionDurations: new Map() };
    Object.defineProperty(window, "__matjarkVitals", { value: state, configurable: false });
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        if (entries.length) state.lcp = entries.at(-1).startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) state.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.interactionId || !Number.isFinite(entry.duration)) continue;
          const previous = state.interactionDurations.get(entry.interactionId) ?? 0;
          state.interactionDurations.set(entry.interactionId, Math.max(previous, entry.duration));
        }
      }).observe({ type: "event", buffered: true, durationThreshold: 16 });
    } catch { /* Unsupported Web Vitals APIs remain null in the sample. */ }
  });

  async function runPhase(phase, repetition) {
    networkRows.clear();
    initiators.clear();
    const started = performance.now();
    let finalUrl = null;
    let navigationError = null;
    let responseStatus = null;
    let responseHeaders = {};
    let contentReadyMs = null;
    let contentReadyError = null;
    let interactionError = null;
    try {
      const response = await page.goto(new URL(path, site).href, { waitUntil: "load", timeout: 45_000 });
      finalUrl = response?.url() ?? page.url();
      responseStatus = response?.status() ?? null;
      responseHeaders = response ? await response.allHeaders() : {};
    } catch (error) {
      navigationError = error instanceof Error ? error.message : "navigation_failed";
      finalUrl = page.url();
    }
    const readySelector = readySelectors[path];
    if (!navigationError && readySelector) {
      try {
        await page.locator(readySelector).first().waitFor({ state: "visible", timeout: 5_000 });
        contentReadyMs = Number((performance.now() - started).toFixed(1));
      } catch (error) {
        contentReadyError = error instanceof Error ? error.message : "ready_selector_not_found";
      }
    }
    const interactionSelector = interactionSelectors[path];
    if (!navigationError && interactionSelector) {
      try {
        await page.locator(interactionSelector).first().click({ timeout: 5_000, noWaitAfter: true });
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      } catch (error) {
        interactionError = error instanceof Error ? error.message : "interaction_failed";
      }
    }
    const browserMetrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const resources = performance.getEntriesByType("resource");
      const state = window.__matjarkVitals;
      const interactionDurations = state ? [...state.interactionDurations.values()].sort((left, right) => left - right) : [];
      const inp = interactionDurations.length ? interactionDurations[Math.max(0, Math.ceil(interactionDurations.length * 0.98) - 1)] : null;
      return {
        ttfbMs: nav ? Number(nav.responseStart.toFixed(1)) : null,
        navigationDurationMs: nav ? Number(nav.duration.toFixed(1)) : null,
        domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(1)) : null,
        loadMs: nav ? Number(nav.loadEventEnd.toFixed(1)) : null,
        transferredBytes: resources.reduce((sum, entry) => sum + (entry.transferSize || 0), nav?.transferSize || 0),
        resourceCount: resources.length + (nav ? 1 : 0),
        lcpMs: state?.lcp === null || state?.lcp === undefined ? null : Number(state.lcp.toFixed(1)),
        cls: state ? Number(state.cls.toFixed(4)) : null,
        inpMs: inp === null ? null : Number(inp.toFixed(1)),
        observedInteractionCount: interactionDurations.length,
      };
    });
    const finalPath = finalUrl ? new URL(finalUrl).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ":id") : null;
    const requestedPath = path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ":id");
    const outcome = navigationError || responseStatus === null || responseStatus >= 400
      ? "failed"
      : finalPath !== requestedPath
        ? "redirected"
        : "loaded";
    const responses = [...networkRows.values()];
    results.push({
      path: requestedPath,
      device: device.name,
      phase,
      repetition,
      mode,
      outcome,
      responseStatus,
      finalUrl: finalPath,
      navigationError,
      readySelectorConfigured: Boolean(readySelector),
      contentReadyMs,
      contentReadyError,
      interactionSelectorConfigured: Boolean(interactionSelector),
      interactionError,
      proxyMs: responseHeaders["x-matjark-proxy-ms"] ? Number(responseHeaders["x-matjark-proxy-ms"]) : null,
      authMs: responseHeaders["x-matjark-auth-ms"] ? Number(responseHeaders["x-matjark-auth-ms"]) : null,
      proxySupabaseRequestCount: responseHeaders["x-matjark-supabase-requests"] ? Number(responseHeaders["x-matjark-supabase-requests"]) : null,
      totalMs: Number((performance.now() - started).toFixed(1)),
      ...browserMetrics,
      networkSummary: summarizeNetwork(responses),
      cdpTransferredBytes: responses.reduce((sum, row) => sum + (Number.isFinite(row.encodedBytes) ? row.encodedBytes : 0), 0),
      responses,
    });
  }

  try {
    await runPhase("cold", repetition);
    await runPhase("warm", repetition);
  } finally {
    await context.close();
  }
}

try {
  for (const device of devices) {
    for (const path of routes) {
      for (let repetition = 1; repetition <= repetitions; repetition += 1) {
        await sampleRoute(path, device, repetition);
      }
    }
  }
} finally {
  await browser.close();
}

process.stdout.write(`${JSON.stringify({
  mode,
  baseUrl: site.origin,
  sampledAt: new Date().toISOString(),
  repetitions,
  routeCount: routes.length,
  deviceCount: devices.length,
  dynamicRouteTemplates: discoveredRoutes.dynamicTemplates.sort(),
  summary: summarizeResults(results),
  durationNote: "Each response duration runs from request start through response-body completion; responseHeadersMs measures request start through response headers.",
  coldWarmNote: "Cold is the first navigation in a fresh browser context; warm is the repeat in that context. Server, database, and filesystem caches are not cleared or restarted.",
  inpNote: "INP is derived from observed Event Timing entries after the configured safe click selector. Without an interaction selector, it is null. Event Timing support and its 16ms threshold are browser dependent.",
  readinessNote: "contentReadyMs is measured only for MATJARK_PERF_READY_SELECTORS entries; selectors must identify data-backed content, not a loading shell.",
  percentileNote: "P50 requires at least 3 successful samples; P95 requires at least 20. Redirects and failed navigations are reported separately and excluded from loaded-route summaries.",
  serverTimingNote: "Proxy/Auth durations are read from diagnostic response headers when MATJARK_PERF_DIAGNOSTICS=1; Supabase per-request detail is in network rows and server diagnostic logs.",
  results,
}, null, 2)}\n`);
