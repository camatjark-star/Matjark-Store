import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseFetchTracker } from "@/lib/performance-diagnostics";

export async function proxy(request: NextRequest) {
  const startedAt = performance.now();
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const redirect = NextResponse.redirect(new URL("/?setup=supabase", request.url));
    redirect.headers.set("x-request-id", requestId);
    redirect.headers.set("x-matjark-proxy-ms", (performance.now() - startedAt).toFixed(1));
    return redirect;
  }

  let response = NextResponse.next({ request });
  const fetchTracker = createSupabaseFetchTracker();
  const cookieMetrics = { reads: 0, readMs: 0, writes: 0, writtenCookies: 0, writeMs: 0 };
  const supabase = createServerClient(url, key, {
    global: { fetch: fetchTracker.fetch },
    cookies: {
      getAll: () => {
        const cookieStartedAt = performance.now();
        cookieMetrics.reads += 1;
        try {
          return request.cookies.getAll();
        } finally {
          cookieMetrics.readMs += performance.now() - cookieStartedAt;
        }
      },
      setAll(cookiesToSet) {
        const cookieStartedAt = performance.now();
        cookieMetrics.writes += 1;
        cookieMetrics.writtenCookies += cookiesToSet.length;
        try {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        } finally {
          cookieMetrics.writeMs += performance.now() - cookieStartedAt;
        }
      },
    },
  });
  const authStartedAt = performance.now();
  // getClaims verifies asymmetric JWTs locally, and falls back to getUser for
  // symmetric signing keys. It also refreshes near-expiry sessions via setAll.
  const { data, error } = await supabase.auth.getClaims();
  const authDurationMs = performance.now() - authStartedAt;
  const addTimingHeaders = (nextResponse: NextResponse) => {
    nextResponse.headers.set("x-request-id", requestId);
    nextResponse.headers.set("x-matjark-auth-ms", authDurationMs.toFixed(1));
    return nextResponse;
  };
  const finish = (nextResponse: NextResponse, decision: "continue" | "login" | "auth-unavailable" | "setup") => {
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
      proxyDurationMs: Number(proxyDurationMs.toFixed(1)),
    }));
    nextResponse.headers.set("x-matjark-proxy-ms", proxyDurationMs.toFixed(1));
    nextResponse.headers.set("x-matjark-supabase-requests", String(network.fetchCount));
    return addTimingHeaders(nextResponse);
  };
  const decisionStartedAt = performance.now();
  const userId = typeof data?.claims.sub === "string" ? data.claims.sub : null;
  if (!userId && error && (
    error.name === "AuthRetryableFetchError"
    || error.status === undefined
    || error.status >= 500
  )) {
    console.error("Could not verify the session because the auth service is temporarily unavailable.", {
      requestId,
      errorName: error.name,
      status: error.status ?? null,
    });
    return finish(new NextResponse("تعذر التحقق من الجلسة مؤقتًا. لم يتم تسجيل خروجك؛ حاول تحديث الصفحة بعد قليل.", {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "5",
      },
    }), "auth-unavailable");
  }
  if (!userId) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname);
    return finish(NextResponse.redirect(login), "login");
  }
  return finish(response, "continue");
}

export const config = {
  matcher: ["/account/:path*", "/merchant/:path*", "/admin/:path*", "/cart", "/checkout", "/favorites"],
};
