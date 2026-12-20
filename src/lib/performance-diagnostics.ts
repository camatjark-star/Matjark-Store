import "server-only";

type SupabaseService = "auth" | "database" | "rpc" | "storage" | "realtime" | "other";

export type SupabaseFetchSnapshot = {
  fetchCount: number;
  fetchDurationMs: number;
  byService: Record<SupabaseService, { count: number; durationMs: number }>;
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
});

function serviceFor(input: RequestInfo | URL): SupabaseService {
  const url = input instanceof Request ? input.url : String(input);
  try {
    const pathname = new URL(url).pathname;
    if (pathname.startsWith("/auth/v1/")) return "auth";
    if (pathname.startsWith("/rest/v1/rpc/")) return "rpc";
    if (pathname.startsWith("/rest/v1/")) return "database";
    if (pathname.startsWith("/storage/v1/")) return "storage";
    if (pathname.startsWith("/realtime/v1/")) return "realtime";
  } catch {
    // Keep diagnostics useful when a non-URL RequestInfo is passed.
  }
  return "other";
}

export function createSupabaseFetchTracker() {
  const snapshot = emptySnapshot();
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const service = serviceFor(input);
    const startedAt = performance.now();
    snapshot.fetchCount += 1;
    snapshot.byService[service].count += 1;
    try {
      return await globalThis.fetch(input, init);
    } finally {
      const durationMs = performance.now() - startedAt;
      snapshot.fetchDurationMs += durationMs;
      snapshot.byService[service].durationMs += durationMs;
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

export function logServerPerformance(event: string, details: Record<string, unknown>) {
  if (process.env.MATJARK_PERF_DIAGNOSTICS !== "1") return;
  console.info(JSON.stringify({ event, ...details }));
}

export function monotonicNow() {
  return performance.now();
}
