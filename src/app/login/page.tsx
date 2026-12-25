import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/forms/auth-form";
export const metadata: Metadata = { title: "تسجيل الدخول", robots: { index: false, follow: false } };
export default function LoginPage() {
  return <Suspense fallback={<div className="mx-auto min-h-[18rem] max-w-md animate-pulse rounded-2xl bg-[var(--surface)]" aria-label="جاري تحميل صفحة تسجيل الدخول" />}><AuthForm mode="login" /></Suspense>;
}

