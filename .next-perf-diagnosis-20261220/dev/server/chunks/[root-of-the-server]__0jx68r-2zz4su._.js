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
    ()=>registerSupabaseFetchTracker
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
        }
    });
function serviceFor(input) {
    const url = input instanceof Request ? input.url : String(input);
    try {
        const pathname = new URL(url).pathname;
        if (pathname.startsWith("/auth/v1/")) return "auth";
        if (pathname.startsWith("/rest/v1/rpc/")) return "rpc";
        if (pathname.startsWith("/rest/v1/")) return "database";
        if (pathname.startsWith("/storage/v1/")) return "storage";
        if (pathname.startsWith("/realtime/v1/")) return "realtime";
    } catch  {
    // Keep diagnostics useful when a non-URL RequestInfo is passed.
    }
    return "other";
}
function createSupabaseFetchTracker() {
    const snapshot = emptySnapshot();
    const fetch = async (input, init)=>{
        const service = serviceFor(input);
        const startedAt = performance.now();
        snapshot.fetchCount += 1;
        snapshot.byService[service].count += 1;
        try {
            return await globalThis.fetch(input, init);
        } finally{
            const durationMs = performance.now() - startedAt;
            snapshot.fetchDurationMs += durationMs;
            snapshot.byService[service].durationMs += durationMs;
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
function logServerPerformance(event, details) {
    if (process.env.MATJARK_PERF_DIAGNOSTICS !== "1") return;
    console.info(JSON.stringify({
        event,
        ...details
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
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const url = ("TURBOPACK compile-time value", "http://127.0.0.1:54321") || process.env.SUPABASE_URL;
    const key = ("TURBOPACK compile-time value", "matjark-cache-check-public-key") || ("TURBOPACK compile-time value", "matjark-cache-check-anon-key");
    if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
    ;
    let response = __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next({
        request
    });
    const fetchTracker = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$performance$2d$diagnostics$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["createSupabaseFetchTracker"])();
    const cookieMetrics = {
        reads: 0,
        readMs: 0,
        writes: 0,
        writtenCookies: 0,
        writeMs: 0
    };
    const supabase = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$ssr$2f$dist$2f$module$2f$createServerClient$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["createServerClient"])(url, key, {
        global: {
            fetch: fetchTracker.fetch
        },
        cookies: {
            getAll: ()=>{
                const cookieStartedAt = performance.now();
                cookieMetrics.reads += 1;
                try {
                    return request.cookies.getAll();
                } finally{
                    cookieMetrics.readMs += performance.now() - cookieStartedAt;
                }
            },
            setAll (cookiesToSet) {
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
    const authStartedAt = performance.now();
    // getClaims verifies asymmetric JWTs locally, and falls back to getUser for
    // symmetric signing keys. It also refreshes near-expiry sessions via setAll.
    const { data, error } = await supabase.auth.getClaims();
    const authDurationMs = performance.now() - authStartedAt;
    const addTimingHeaders = (nextResponse)=>{
        nextResponse.headers.set("x-request-id", requestId);
        nextResponse.headers.set("x-matjark-auth-ms", authDurationMs.toFixed(1));
        return nextResponse;
    };
    const finish = (nextResponse, decision)=>{
        const proxyDurationMs = performance.now() - startedAt;
        const redirectDecisionMs = performance.now() - decisionStartedAt;
        const network = fetchTracker.snapshot();
        console.info(JSON.stringify({
            event: "matjark_proxy",
            requestId,
            pathname: request.nextUrl.pathname,
            decision,
            sessionRetrievalCalls: cookieMetrics.reads,
            sessionRetrievalMs: Number(cookieMetrics.readMs.toFixed(1)),
            authenticationCalls: 1,
            authenticationMs: Number(authDurationMs.toFixed(1)),
            authorizationChecks: 0,
            authorizationMs: 0,
            supabaseRequestCount: network.fetchCount,
            supabaseRequestMs: Number(network.fetchDurationMs.toFixed(1)),
            supabaseByService: network.byService,
            cookieWriteCalls: cookieMetrics.writes,
            cookieCountWritten: cookieMetrics.writtenCookies,
            cookieWriteMs: Number(cookieMetrics.writeMs.toFixed(1)),
            redirectDecisionMs: Number(redirectDecisionMs.toFixed(1)),
            remainingProxyMs: Number(Math.max(0, proxyDurationMs - authDurationMs - redirectDecisionMs).toFixed(1)),
            proxyDurationMs: Number(proxyDurationMs.toFixed(1))
        }));
        nextResponse.headers.set("x-matjark-proxy-ms", proxyDurationMs.toFixed(1));
        nextResponse.headers.set("x-matjark-supabase-requests", String(network.fetchCount));
        return addTimingHeaders(nextResponse);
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