import { NextResponse, type NextRequest } from "next/server";
import { createAuthFailureUrl, resolveAuthCallbackOrigin, safeAuthDestination } from "@/lib/auth-redirect";
import { appOrigins, appRoutes } from "@/lib/app-origins";
import { createClient } from "@/lib/supabase/server";

function redirectWithoutCaching(destination: URL | string) {
  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Expires", "0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const requestUrl = new URL(origin);
  const isLocalRequest = ["localhost", "127.0.0.1", "[::1]"].includes(requestUrl.hostname);
  const destinationOrigin = resolveAuthCallbackOrigin(
    process.env.NODE_ENV === "production",
    isLocalRequest ? { hostname: requestUrl.hostname, origin } : undefined,
    appOrigins.customer,
  );
  const destination = safeAuthDestination(next, appRoutes.store, destinationOrigin);
  if (origin !== destinationOrigin) {
    console.warn("Rejected auth callback received on a non-customer app origin.");
    return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin));
  }

  if (!code || searchParams.has("error")) {
    return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin));
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Could not exchange the auth authorization code for a session.", {
        code: error.code ?? null,
        status: error.status ?? null,
        name: error.name,
      });
    } else {
      return redirectWithoutCaching(new URL(destination, destinationOrigin));
    }
  } catch (error) {
    console.error("Could not complete the auth callback.", error instanceof Error ? error.name : "UnknownError");
  }

  return redirectWithoutCaching(createAuthFailureUrl(destination, destinationOrigin));
}

