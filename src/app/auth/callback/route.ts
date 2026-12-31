import { NextResponse, type NextRequest } from "next/server";
import { createAuthFailureUrl, resolveAuthCallbackOrigin, safeAuthDestination } from "@/lib/auth-redirect";
import { appOrigins, appRoutes } from "@/lib/app-origins";
import { classifyGoogleOAuthExchangeError, getGoogleOAuthProviderFailure, getSafeOAuthErrorDetails } from "@/lib/oauth-callback";
import { createClient } from "@/lib/supabase/server";

function redirectWithoutCaching(destination: URL | string) {
  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Expires", "0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

function logCallbackFailure(stage: string, reason: string, returnPath: string, error?: unknown) {
  console.error("Google OAuth callback failed.", {
    app: "customer",
    stage,
    reason,
    returnPath,
    ...(error ? getSafeOAuthErrorDetails(error) : {}),
  });
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const requestUrl = new URL(origin);
  const isLocalRequest = ["localhost", "127.0.0.1", "[::1]"].includes(requestUrl.hostname);
  const destinationOrigin = resolveAuthCallbackOrigin(
    process.env.NODE_ENV === "production",
    isLocalRequest ? { hostname: requestUrl.hostname, origin } : undefined,
    appOrigins.customer,
  );
  const requestedNext = searchParams.get("next");
  const destination = safeAuthDestination(requestedNext, appRoutes.store, destinationOrigin);
  const returnPath = new URL(destination, destinationOrigin).pathname;

  if (origin !== destinationOrigin || (requestedNext && destination === appRoutes.store && requestedNext !== appRoutes.store)) {
    const reason = "GOOGLE_OAUTH_INVALID_REDIRECT";
    logCallbackFailure("callback_validation", reason, returnPath);
    return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, reason));
  }

  const providerFailure = getGoogleOAuthProviderFailure(searchParams);
  if (providerFailure) {
    logCallbackFailure("provider_callback", providerFailure, returnPath);
    return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, providerFailure));
  }

  let cookieWriteCount = 0;
  let cookiePersistenceFailed = false;
  let stage = "client_initialization";
  try {
    const supabase = await createClient({
      onCookieWrite(observation) {
        if (observation.ok) cookieWriteCount += observation.count;
        else cookiePersistenceFailed = true;
      },
    });
    stage = "code_exchange";
    const { data, error } = await supabase.auth.exchangeCodeForSession(code!);
    if (error) {
      const reason = cookiePersistenceFailed
        ? "GOOGLE_OAUTH_SESSION_PERSISTENCE_FAILED"
        : classifyGoogleOAuthExchangeError(error);
      logCallbackFailure(stage, reason, returnPath, error);
      return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, reason));
    }
    if (!data.session) {
      const reason = "GOOGLE_OAUTH_SESSION_NOT_CREATED";
      logCallbackFailure("session_creation", reason, returnPath);
      return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, reason));
    }
    if (cookiePersistenceFailed || cookieWriteCount === 0) {
      const reason = "GOOGLE_OAUTH_SESSION_PERSISTENCE_FAILED";
      logCallbackFailure("cookie_persistence", reason, returnPath);
      return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, reason));
    }

    stage = "session_verification";
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user || user.id !== data.session.user.id) {
      const reason = "GOOGLE_OAUTH_SESSION_NOT_CREATED";
      logCallbackFailure(stage, reason, returnPath, userError);
      return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, reason));
    }

    return redirectWithoutCaching(new URL(destination, destinationOrigin));
  } catch (error) {
    const reason = cookiePersistenceFailed
      ? "GOOGLE_OAUTH_SESSION_PERSISTENCE_FAILED"
      : classifyGoogleOAuthExchangeError(error);
    logCallbackFailure(stage, reason, returnPath, error);
    return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin, reason));
  }
}

