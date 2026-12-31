import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseFetchTracker } from "@/lib/performance-diagnostics";
import { appOrigins, appRoutes } from "@/lib/app-origins";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const publicSessionRefreshPath = pathname === appRoutes.register || pathname.startsWith("/used-market/");
  if (/^\/api\/(?:admin|merchant|drivers)(?:\/|$)/.test(pathname)) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (pathname === appRoutes.controlMerchantApplication) {
    const requestUrl = new URL(request.url);
    const redirect = new URL(appRoutes.externalAppRedirect, request.url);
    redirect.searchParams.set("destination", "merchant-application");
    for (const [key, value] of requestUrl.searchParams) {
      if (key !== "_rsc" && key !== "destination") redirect.searchParams.append(key, value);
    }
    return NextResponse.rewrite(redirect);
  }
  const separateApp = pathname === appRoutes.controlAdmin || pathname.startsWith(`${appRoutes.controlAdmin}/`)
    || pathname === appRoutes.controlMerchant || pathname.startsWith(`${appRoutes.controlMerchant}/`)
    || pathname === appRoutes.controlMerchantApplicationLegacy
    ? appOrigins.control
    : pathname === appRoutes.driverPortal || pathname.startsWith(`${appRoutes.driverPortal}/`) ? appOrigins.driver : null;
  if (separateApp) {
    const destination = new URL(`${pathname}${request.nextUrl.search}`, separateApp);
    return NextResponse.redirect(destination, 307);
  }

  const startedAt = performance.now();
  const diagnosticsEnabled = process.env.MATJARK_PERF_DIAGNOSTICS === "1";
  const requestId = diagnosticsEnabled ? crypto.randomUUID() : "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const redirect = NextResponse.redirect(new URL("/?setup=supabase", request.url));
    if (diagnosticsEnabled) {
      redirect.headers.set("x-request-id", requestId);
      redirect.headers.set("x-matjark-proxy-ms", (performance.now() - startedAt).toFixed(1));
    }
    return redirect;
  }

  let response = NextResponse.next({ request });
  const fetchTracker = diagnosticsEnabled ? createSupabaseFetchTracker() : null;
  const cookieMetrics = { reads: 0, readMs: 0, writes: 0, writtenCookies: 0, writeMs: 0 };
  const supabase = createServerClient(url, key, {
    cookieOptions: supabaseCookieOptions,
    auth: { flowType: "pkce", autoRefreshToken: false, detectSessionInUrl: false, persistSession: true },
    ...(fetchTracker ? { global: { fetch: fetchTracker.fetch } } : {}),
    cookies: {
      getAll: () => {
        if (!diagnosticsEnabled) return request.cookies.getAll();
        const cookieStartedAt = performance.now();
        cookieMetrics.reads += 1;
        try {
          return request.cookies.getAll();
        } finally {
          cookieMetrics.readMs += performance.now() - cookieStartedAt;
        }
      },
      setAll(cookiesToSet, headers) {
        if (!diagnosticsEnabled) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          for (const name of ["Cache-Control", "Expires", "Pragma"] as const) {
            const value = headers[name] ?? headers[name.toLowerCase()];
            if (value) response.headers.set(name, value);
          }
          return;
        }
        const cookieStartedAt = performance.now();
        cookieMetrics.writes += 1;
        cookieMetrics.writtenCookies += cookiesToSet.length;
        try {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          for (const name of ["Cache-Control", "Expires", "Pragma"] as const) {
            const value = headers[name] ?? headers[name.toLowerCase()];
            if (value) response.headers.set(name, value);
          }
        } finally {
          cookieMetrics.writeMs += performance.now() - cookieStartedAt;
        }
      },
    },
  });
  const authStartedAt = diagnosticsEnabled ? performance.now() : 0;
  // getClaims verifies asymmetric JWTs locally, and falls back to getUser for
  // symmetric signing keys. It also refreshes near-expiry sessions via setAll.
  const { data, error } = await supabase.auth.getClaims();
  const authDurationMs = diagnosticsEnabled ? performance.now() - authStartedAt : 0;
  const finish = (nextResponse: NextResponse, decision: "continue" | "login" | "auth-unavailable" | "setup") => {
    if (!diagnosticsEnabled || !fetchTracker) return nextResponse;
    const proxyDurationMs = performance.now() - startedAt;
    const redirectDecisionMs = performance.now() - decisionStartedAt;
    const network = fetchTracker.snapshot();
    const authRequests = network.requests.filter((item) => item.service === "auth");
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
      tokenRefreshRequestObserved: authRequests.some((item) => item.requestType === "refresh_session"),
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
      proxyDurationMs: Number(proxyDurationMs.toFixed(1)),
    }));
    nextResponse.headers.set("x-request-id", requestId);
    nextResponse.headers.set("x-matjark-auth-ms", authDurationMs.toFixed(1));
    nextResponse.headers.set("x-matjark-proxy-ms", proxyDurationMs.toFixed(1));
    nextResponse.headers.set("x-matjark-supabase-requests", String(network.fetchCount));
    return nextResponse;
  };
  const decisionStartedAt = performance.now();
  const userId = typeof data?.claims.sub === "string" ? data.claims.sub : null;
  if (!userId && !publicSessionRefreshPath && error && (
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
  if (!userId && !publicSessionRefreshPath) {
    const login = new URL(appRoutes.login, request.url);
    login.searchParams.set("next", request.nextUrl.pathname);
    return finish(NextResponse.redirect(login), "login");
  }
  return finish(response, "continue");
}

export const config = {
  matcher: ["/account/:path*", "/cart", "/checkout", "/favorites", "/admin/:path*", "/merchant/:path*", "/driver/:path*", "/become-merchant", "/register", "/used-market/:id", "/api/admin/:path*", "/api/merchant/:path*", "/api/drivers/:path*"],
};
