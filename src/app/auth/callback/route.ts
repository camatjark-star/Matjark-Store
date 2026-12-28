import { NextResponse, type NextRequest } from "next/server";
import { resolveAuthCallbackOrigin, safeAuthDestination } from "@/lib/auth-redirect";
import { appOrigins, appRoutes } from "@/lib/app-origins";
import { createClient } from "@/lib/supabase/server";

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
    return NextResponse.redirect(new URL(appRoutes.login, destinationOrigin));
  }

  if (!code || searchParams.has("error")) {
    const failurePath = destination === appRoutes.updatePassword
      ? `${appRoutes.resetPassword}?auth=recovery_failed`
      : `${appRoutes.login}?auth=google_failed`;
    return NextResponse.redirect(new URL(failurePath, destinationOrigin));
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
      return NextResponse.redirect(new URL(destination, destinationOrigin));
    }
  } catch (error) {
    console.error("Could not complete the auth callback.", error instanceof Error ? error.name : "UnknownError");
  }

  const failurePath = destination === appRoutes.updatePassword
    ? `${appRoutes.resetPassword}?auth=recovery_failed`
    : `${appRoutes.login}?auth=google_failed`;
  return NextResponse.redirect(new URL(failurePath, destinationOrigin));
}

