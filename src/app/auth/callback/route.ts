import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const destination = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : "/welcome";

  if (!code || searchParams.has("error")) {
    return NextResponse.redirect(new URL("/login?auth=google_failed", origin));
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destination, origin));
  } catch {
    // Keep authentication details out of the URL and show a generic retry message.
  }

  return NextResponse.redirect(new URL("/login?auth=google_failed", origin));
}

