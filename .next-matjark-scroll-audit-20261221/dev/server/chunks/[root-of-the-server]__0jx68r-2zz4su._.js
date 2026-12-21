module.exports=["[project]/src/lib/performance-diagnostics.ts [middleware] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "createSupabaseFetchTracker",
    ()=>createSupabaseFetchTracker,
    "getSupabaseFetchSnapshot",
    ()=>getSupabaseFetchSnapshot,
    "logServerPerformance",
    ()=>logServerPerformance,
    "monotonicNow",
    ()=>monotonicNow,
    "registerSupabaseFetchTracker",
    ()=>registerSupabaseFetchTracker,
    "summarizeSupabaseFetches",
    ()=>summarizeSupabaseFetches
]);
;
const emptySnapshot = ()=>({
        fetchCount: 0,
        fetchDurationMs: 0,
        byService: {
            auth: {
                count: 0,
                durationMs: 0
            },
            database: {
                count: 0,
                durationMs: 0
            },
            rpc: {
                count: 0,
                durationMs: 0
            },
            storage: {
                count: 0,
                durationMs: 0
            },
            realtime: {
                count: 0,
                durationMs: 0
            },
            other: {
                count: 0,
                durationMs: 0
            }
        },
        requests: []
    });
function requestDetails(input, init) {
    const requestUrl = input instanceof Request ? input.url : String(input);
    const method = String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    try {
        const url = new URL(requestUrl);
        const pathname = url.pathname;
        let service = "other";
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
        return {
            service,
            method,
            endpoint,
            requestType
        };
    } catch  {
        return {
            service: "other",
            method,
            endpoint: "other",
            requestType: "other"
        };
    }
}
function createSupabaseFetchTracker() {
    const snapshot = emptySnapshot();
    const fetch = async (input, init)=>{
        const details = requestDetails(input, init);
        const trace = {
            ...details,
            durationMs: 0,
            status: null,
            errorCategory: null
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
        } finally{
            const durationMs = performance.now() - startedAt;
            trace.durationMs = Number(durationMs.toFixed(1));
            snapshot.fetchDurationMs += durationMs;
            snapshot.byService[details.service].durationMs += durationMs;
        }
    };
    return {
        fetch,
        snapshot: ()=>structuredClone(snapshot)
    };
}
const clientTrackers = new WeakMap();
function registerSupabaseFetchTracker(client, tracker) {
    clientTrackers.set(client, tracker);
}
function getSupabaseFetchSnapshot(client) {
    return clientTrackers.get(client)?.snapshot() ?? emptySnapshot();
}
function summarizeSupabaseFetches(snapshot) {
    return {
        supabaseRequestCount: snapshot.fetchCount,
        supabaseRequestMs: Number(snapshot.fetchDurationMs.toFixed(1)),
        authRequestCount: snapshot.byService.auth.count,
        databaseRequestCount: snapshot.byService.database.count,
        rpcRequestCount: snapshot.byService.rpc.count,
        storageRequestCount: snapshot.byService.storage.count
    };
}
function logServerPerformance(event, details) {
    if (process.env.MATJARK_PERF_DIAGNOSTICS !== "1") return;
    const values = typeof details === "function" ? details() : details;
    console.info(JSON.stringify({
        event,
        ...values
    }));
}
function monotonicNow() {
    return performance.now();
}
}),"[project]/src/proxy.ts [middleware] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "config",
    ()=>config,
    "proxy",
    ()=>proxy
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$ssr$2f$dist$2f$module$2f$createServerClient$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/@supabase/ssr/dist/module/createServerClient.js [middleware] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [middleware] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$performance$2d$diagnostics$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/performance-diagnostics.ts [middleware] (ecmascript)");
;
;
;
async function proxy(request) {
    const startedAt = performance.now();
    const diagnosticsEnabled = process.env.MATJARK_PERF_DIAGNOSTICS === "1";
    const requestId = diagnosticsEnabled ? crypto.randomUUID() : "";
    const url = ("TURBOPACK compile-time value", "http://localhost:55321") || process.env.SUPABASE_URL;
    const key = ("TURBOPACK compile-time value", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0") || ("TURBOPACK compile-time value", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0");
    if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
    ;
    let response = __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next({
        request
    });
    const fetchTracker = diagnosticsEnabled ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$performance$2d$diagnostics$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["createSupabaseFetchTracker"])() : null;
    const cookieMetrics = {
        reads: 0,
        readMs: 0,
        writes: 0,
        writtenCookies: 0,
        writeMs: 0
    };
    const supabase = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$ssr$2f$dist$2f$module$2f$createServerClient$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["createServerClient"])(url, key, {
        ...fetchTracker ? {
            global: {
                fetch: fetchTracker.fetch
            }
        } : {},
        cookies: {
            getAll: ()=>{
                if (!diagnosticsEnabled) return request.cookies.getAll();
                const cookieStartedAt = performance.now();
                cookieMetrics.reads += 1;
                try {
                    return request.cookies.getAll();
                } finally{
                    cookieMetrics.readMs += performance.now() - cookieStartedAt;
                }
            },
            setAll (cookiesToSet) {
                if (!diagnosticsEnabled) {
                    cookiesToSet.forEach(({ name, value })=>request.cookies.set(name, value));
                    response = __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next({
                        request
                    });
                    cookiesToSet.forEach(({ name, value, options })=>response.cookies.set(name, value, options));
                    return;
                }
                const cookieStartedAt = performance.now();
                cookieMetrics.writes += 1;
                cookieMetrics.writtenCookies += cookiesToSet.length;
                try {
                    cookiesToSet.forEach(({ name, value })=>request.cookies.set(name, value));
                    response = __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next({
                        request
                    });
                    cookiesToSet.forEach(({ name, value, options })=>response.cookies.set(name, value, options));
                } finally{
                    cookieMetrics.writeMs += performance.now() - cookieStartedAt;
                }
            }
        }
    });
    const authStartedAt = diagnosticsEnabled ? performance.now() : 0;
    // getClaims verifies asymmetric JWTs locally, and falls back to getUser for
    // symmetric signing keys. It also refreshes near-expiry sessions via setAll.
    const { data, error } = await supabase.auth.getClaims();
    const authDurationMs = diagnosticsEnabled ? performance.now() - authStartedAt : 0;
    const finish = (nextResponse, decision)=>{
        if (!diagnosticsEnabled || !fetchTracker) return nextResponse;
        const proxyDurationMs = performance.now() - startedAt;
        const redirectDecisionMs = performance.now() - decisionStartedAt;
        const network = fetchTracker.snapshot();
        const authRequests = network.requests.filter((item)=>item.service === "auth");
        console.info(JSON.stringify({
            event: "matjark_proxy",
            requestId,
            pathname: request.nextUrl.pathname,
            decision,
            sessionRetrievalCalls: cookieMetrics.reads,
            sessionRetrievalMs: Number(cookieMetrics.readMs.toFixed(1)),
            authenticationCalls: 1,
            authenticationMs: Number(authDurationMs.toFixed(1)),
            authRequestCount: authRequests.length,
            authRequestMs: Number(network.byService.auth.durationMs.toFixed(1)),
            authRequests,
            jwtAlgorithm: typeof data?.header?.alg === "string" ? data.header.alg : null,
            hasSigningKeyId: Boolean(data?.header?.kid),
            tokenRefreshRequestObserved: authRequests.some((item)=>item.requestType === "refresh_session"),
            cookieWritesObserved: cookieMetrics.writes > 0,
            authorizationChecks: 0,
            authorizationMs: 0,
            supabaseRequestCount: network.fetchCount,
            supabaseRequestMs: Number(network.fetchDurationMs.toFixed(1)),
            supabaseByService: network.byService,
            supabaseRequests: network.requests,
            cookieWriteCalls: cookieMetrics.writes,
            cookieCountWritten: cookieMetrics.writtenCookies,
            cookieWriteMs: Number(cookieMetrics.writeMs.toFixed(1)),
            redirectDecisionMs: Number(redirectDecisionMs.toFixed(1)),
            remainingProxyMs: Number(Math.max(0, proxyDurationMs - authDurationMs - redirectDecisionMs).toFixed(1)),
            proxyDurationMs: Number(proxyDurationMs.toFixed(1))
        }));
        nextResponse.headers.set("x-request-id", requestId);
        nextResponse.headers.set("x-matjark-auth-ms", authDurationMs.toFixed(1));
        nextResponse.headers.set("x-matjark-proxy-ms", proxyDurationMs.toFixed(1));
        nextResponse.headers.set("x-matjark-supabase-requests", String(network.fetchCount));
        return nextResponse;
    };
    const decisionStartedAt = performance.now();
    const userId = typeof data?.claims.sub === "string" ? data.claims.sub : null;
    if (!userId && error && (error.name === "AuthRetryableFetchError" || error.status === undefined || error.status >= 500)) {
        console.error("Could not verify the session because the auth service is temporarily unavailable.", {
            requestId,
            errorName: error.name,
            status: error.status ?? null
        });
        return finish(new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"]("تعذر التحقق من الجلسة مؤقتًا. لم يتم تسجيل خروجك؛ حاول تحديث الصفحة بعد قليل.", {
            status: 503,
            headers: {
                "Cache-Control": "no-store",
                "Content-Type": "text/plain; charset=utf-8",
                "Retry-After": "5"
            }
        }), "auth-unavailable");
    }
    if (!userId) {
        const login = new URL("/login", request.url);
        login.searchParams.set("next", request.nextUrl.pathname);
        return finish(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].redirect(login), "login");
    }
    return finish(response, "continue");
}
const config = {
    matcher: [
        "/account/:path*",
        "/merchant/:path*",
        "/admin/:path*",
        "/cart",
        "/checkout",
        "/favorites"
    ]
};
}),"[externals]/crypto [external] (crypto, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
}),"[externals]/next/dist/build/adapter/setup-node-env.external.js [external] (next/dist/build/adapter/setup-node-env.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/build/adapter/setup-node-env.external.js", () => require("next/dist/build/adapter/setup-node-env.external.js"));

module.exports = mod;
}),"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/action-async-storage.external.js [external] (next/dist/server/app-render/action-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/action-async-storage.external.js", () => require("next/dist/server/app-render/action-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/after-task-async-storage.external.js [external] (next/dist/server/app-render/after-task-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/after-task-async-storage.external.js", () => require("next/dist/server/app-render/after-task-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/work-async-storage.external.js [external] (next/dist/server/app-render/work-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-async-storage.external.js", () => require("next/dist/server/app-render/work-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/app-render/work-unit-async-storage.external.js [external] (next/dist/server/app-render/work-unit-async-storage.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-unit-async-storage.external.js", () => require("next/dist/server/app-render/work-unit-async-storage.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/lib/incremental-cache/memory-cache.external.js [external] (next/dist/server/lib/incremental-cache/memory-cache.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/lib/incremental-cache/memory-cache.external.js", () => require("next/dist/server/lib/incremental-cache/memory-cache.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/lib/incremental-cache/shared-cache-controls.external.js [external] (next/dist/server/lib/incremental-cache/shared-cache-controls.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/lib/incremental-cache/shared-cache-controls.external.js", () => require("next/dist/server/lib/incremental-cache/shared-cache-controls.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/lib/incremental-cache/tags-manifest.external.js [external] (next/dist/server/lib/incremental-cache/tags-manifest.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/lib/incremental-cache/tags-manifest.external.js", () => require("next/dist/server/lib/incremental-cache/tags-manifest.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/lib/router-utils/instrumentation-globals.external.js [external] (next/dist/server/lib/router-utils/instrumentation-globals.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/lib/router-utils/instrumentation-globals.external.js", () => require("next/dist/server/lib/router-utils/instrumentation-globals.external.js"));

module.exports = mod;
}),"[externals]/next/dist/server/runtime-reacts.external.js [external] (next/dist/server/runtime-reacts.external.js, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/runtime-reacts.external.js", () => require("next/dist/server/runtime-reacts.external.js"));

module.exports = mod;
}),"[externals]/node:async_hooks [external] (node:async_hooks, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:async_hooks", () => require("node:async_hooks"));

module.exports = mod;
}),"[externals]/node:path [external] (node:path, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:path", () => require("node:path"));

module.exports = mod;
}),"[externals]/node:stream [external] (node:stream, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:stream", () => require("node:stream"));

module.exports = mod;
}),"[externals]/path [external] (path, cjs)",((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("path", () => require("path"));

module.exports = mod;
})];

//# sourceMappingURL=%5Broot-of-the-server%5D__0jx68r-2zz4su._.js.map