import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { UpdatePasswordForm } from "@/components/forms/update-password-form";
export const metadata:Metadata={title:"تحديث كلمة المرور",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default async function UpdatePasswordPage(){await requireUser("/account/update-password");return <section className="mx-auto max-w-md px-4 py-10"><h1 className="text-2xl font-black">تعيين كلمة مرور جديدة</h1><p className="mt-2 text-sm text-[var(--muted)]">اختر كلمة مرور جديدة لحسابك.</p><UpdatePasswordForm/></section>;}

