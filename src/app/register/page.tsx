import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/forms/auth-form";
import { createClient } from "@/lib/supabase/server";
import { appRoutes } from "@/lib/app-origins";
export const metadata: Metadata = { title: "إنشاء حساب", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function RegisterPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (user) redirect(appRoutes.store);
  return <Suspense><AuthForm mode="register" /></Suspense>;
}

