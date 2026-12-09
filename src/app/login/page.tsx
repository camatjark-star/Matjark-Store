import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/forms/auth-form";
export const metadata: Metadata = { title: "تسجيل الدخول", robots: { index: false, follow: false } };
export default function LoginPage() { return <Suspense><AuthForm mode="login" /></Suspense>; }

