import "server-only";

type SupabaseService = "auth" | "database" | "rpc" | "storage" | "realtime" | "other";

export type SupabaseFetchSnapshot = {
  fetchCount: number;
  fetchDurationMs: number;
  byService: Record<SupabaseService, { count: number; durationMs: number }>;
  requests: SupabaseRequestTrace[];
};

export type SupabaseRequestTrace = {
  service: SupabaseService;
  method: string;
  endpoint: string;
  requestType: string;
  durationMs: number;
  status: number | null;
  errorCategory: string | null;
};

const emptySnapshot = (): SupabaseFetchSnapshot => ({
  fetchCount: 0,
  fetchDurationMs: 0,
  byService: {
    auth: { count: 0, durationMs: 0 },
    database: { count: 0, durationMs: 0 },
    rpc: { count: 0, durationMs: 0 },
    storage: { count: 0, durationMs: 0 },
    realtime: { count: 0, durationMs: 0 },
    other: { count: 0, durationMs: 0 },
  },
  requests: [],
});

function requestDetails(input: RequestInfo | URL, init?: RequestInit) {
  const requestUrl = input instanceof Request ? input.url : String(input);
  const method = String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  try {
    const url = new URL(requestUrl);
    const pathname = url.pathname;
    let service: SupabaseService = "other";
    let endpoint = "other";
    let requestType = "other";
    if (pathname.startsWith("/auth/v1/")) {
      service = "auth";
      if (pathname === "/auth/v1/token") {
        endpoint = pathname;
        requestType = url.searchParams.get("grant_type") === "refresh_token" ? "refresh_session" : "auth_token";
      } else if (pathname === "/auth/v1/.well-known/jwks.json") {
        endpoint = pathname;
        requestType = "signing_key_lookup";
      } else if (pathname === "/auth/v1/user") {
        endpoint = pathname;
        requestType = "get_user";
      } else {
        endpoint = pathname.replace(/\/[0-9a-f-]{36}(?=\/|$)/gi, "/:id");
        requestType = "auth_endpoint";
      }
    } else if (pathname.startsWith("/rest/v1/rpc/")) {
      service = "rpc";
      endpoint = `/rest/v1/rpc/${pathname.slice("/rest/v1/rpc/".length).split("/")[0] || "rpc"}`;
      requestType = "rpc_call";
    } else if (pathname.startsWith("/rest/v1/")) {
      service = "database";
      endpoint = `/rest/v1/${pathname.slice("/rest/v1/".length).split("/")[0] || "database"}`;
      requestType = "database_request";
    } else if (pathname.startsWith("/storage/v1/")) {
      service = "storage";
      const match = pathname.match(/^\/storage\/v1\/(?:object|sign|upload\/sign)\/([^/]+)/);
      endpoint = match ? `/storage/v1/object/{${match[1]}}` : "/storage/v1";
      requestType = "storage_request";
    } else if (pathname.startsWith("/realtime/v1/")) {
      service = "realtime";
      endpoint = "/realtime/v1";
      requestType = "realtime_request";
    }
    return { service, method, endpoint, requestType };
  } catch {
    return { service: "other" as const, method, endpoint: "other", requestType: "other" };
  }
}

export function createSupabaseFetchTracker() {
  const snapshot = emptySnapshot();
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const details = requestDetails(input, init);
    const trace: SupabaseRequestTrace = {
      ...details,
      durationMs: 0,
      status: null,
      errorCategory: null,
    };
    snapshot.requests.push(trace);
    const startedAt = performance.now();
    snapshot.fetchCount += 1;
    snapshot.byService[details.service].count += 1;
    try {
      const response = await globalThis.fetch(input, init);
      trace.status = response.status;
      if (response.status >= 500) trace.errorCategory = "http_5xx";
      else if (response.status >= 400) trace.errorCategory = "http_4xx";
      return response;
    } catch (error) {
      trace.errorCategory = error instanceof Error ? error.name : "network_error";
      throw error;
    } finally {
      const durationMs = performance.now() - startedAt;
      trace.durationMs = Number(durationMs.toFixed(1));
      snapshot.fetchDurationMs += durationMs;
      snapshot.byService[details.service].durationMs += durationMs;
    }
  };

  return {
    fetch,
    snapshot: () => structuredClone(snapshot),
  };
}

const clientTrackers = new WeakMap<object, ReturnType<typeof createSupabaseFetchTracker>>();

export function registerSupabaseFetchTracker(client: object, tracker: ReturnType<typeof createSupabaseFetchTracker>) {
  clientTrackers.set(client, tracker);
}

export function getSupabaseFetchSnapshot(client: object): SupabaseFetchSnapshot {
  return clientTrackers.get(client)?.snapshot() ?? emptySnapshot();
}

export function summarizeSupabaseFetches(snapshot: SupabaseFetchSnapshot) {
  return {
    supabaseRequestCount: snapshot.fetchCount,
    supabaseRequestMs: Number(snapshot.fetchDurationMs.toFixed(1)),
    authRequestCount: snapshot.byService.auth.count,
    databaseRequestCount: snapshot.byService.database.count,
    rpcRequestCount: snapshot.byService.rpc.count,
    storageRequestCount: snapshot.byService.storage.count,
  };
}

export function logServerPerformance(event: string, details: Record<string, unknown> | (() => Record<string, unknown>)) {
  if (!isPerformanceDiagnosticsEnabled()) return;
  const values = typeof details === "function" ? details() : details;
  console.info(JSON.stringify({ event, ...values }));
}

export function isPerformanceDiagnosticsEnabled() {
  return process.env.NODE_ENV === "development" || process.env.MATJARK_PERF_DIAGNOSTICS === "1";
}

/** Route-scoped timing with no request payloads or identity data; available in local development. */
export function logLocalServerPerformance(event: string, details: Record<string, unknown>) {
  if (!isPerformanceDiagnosticsEnabled()) return;
  console.info(JSON.stringify({ event, ...details }));
}

/** Adds sanitized physical Supabase fetch timings to one request-scoped event. */
export function logLocalSupabasePerformance(event: string, client: object | null, details: Record<string, unknown>) {
  const snapshot = client ? getSupabaseFetchSnapshot(client) : null;
  logLocalServerPerformance(event, {
    ...details,
    supabaseFetchCount: snapshot?.fetchCount ?? null,
    supabaseFetchDurationMs: snapshot ? Number(snapshot.fetchDurationMs.toFixed(1)) : null,
    supabaseByService: snapshot?.byService ?? null,
    // requestDetails() records only normalized service paths, not query strings, IDs, or payloads.
    supabaseRequests: snapshot?.requests ?? null,
  });
}

export function monotonicNow() {
  return performance.now();
}

export function createPerformanceRequestId() {
  return crypto.randomUUID();
}
