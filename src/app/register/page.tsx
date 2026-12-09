import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/forms/auth-form";
export const metadata: Metadata = { title: "إنشاء حساب", robots: { index: false, follow: false } };
export default function RegisterPage() { return <Suspense><AuthForm mode="register" /></Suspense>; }

