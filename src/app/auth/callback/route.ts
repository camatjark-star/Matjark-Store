import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
export async function GET(request: NextRequest) { const code = request.nextUrl.searchParams.get("code"); const next = request.nextUrl.searchParams.get("next"); const destination = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/account"; if (code) { const db = await createClient(); const { error } = await db.auth.exchangeCodeForSession(code); if (!error) return NextResponse.redirect(new URL(destination, request.url)); } return NextResponse.redirect(new URL("/login?message=confirmation", request.url)); }

