import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rejectForeignOrigin, updateListingFromForm } from "@/lib/used-market-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const originError = rejectForeignOrigin(request);
  if (originError) return originError;
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "authentication" }, { status: 401 });
  try {
    const { id } = await params;
    return await updateListingFromForm(db, user.id, id, await request.formData());
  } catch {
    return NextResponse.json({ error: "save" }, { status: 400 });
  }
}
