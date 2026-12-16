import { NextResponse, type NextRequest } from "next/server";
import { safeAuthDestination } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const destination = safeAuthDestination(next, "/account");

  if (!code || searchParams.has("error")) {
    return NextResponse.redirect(new URL("/login?auth=google_failed", origin));
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Could not exchange the OAuth authorization code for a session.", error);
    } else {
      return NextResponse.redirect(new URL(destination, origin));
    }
  } catch (error) {
    console.error("Could not complete the OAuth callback.", error);
  }

  return NextResponse.redirect(new URL("/login?auth=google_failed", origin));
}

