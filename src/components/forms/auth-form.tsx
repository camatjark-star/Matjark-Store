"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { safeAuthDestination } from "@/lib/auth-redirect";

export function AuthForm({ mode }: { mode: "login" | "register" | "reset" }) {
  const router = useRouter(); const params = useSearchParams(); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(params.get("auth") === "google_failed" ? "تعذر إكمال تسجيل الدخول عبر Google. حاول مرة أخرى." : "");
  const next = safeAuthDestination(params.get("next"), mode === "register" ? "/welcome" : "/account");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); const form = new FormData(event.currentTarget); const email = String(form.get("email") || "").trim(); const password = String(form.get("password") || ""); const db = createClient();
    try {
      if (mode === "reset") { const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: authCallbackUrl("/account/update-password") }); if (error) throw error; setMessage("إذا كان البريد مسجلاً، ستصلك رسالة لاستعادة كلمة المرور."); return; }
      if (mode === "register") { const { error } = await db.auth.signUp({ email, password, options: { data: { full_name: String(form.get("full_name") || "").trim() }, emailRedirectTo: authCallbackUrl(next) } }); if (error) throw error; setMessage("تحقق من بريدك الإلكتروني لتأكيد إنشاء الحساب."); return; }
      const { error } = await db.auth.signInWithPassword({ email, password }); if (error) throw error; router.replace(next); router.refresh();
    } catch { setMessage(mode === "login" ? "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور." : "تعذر إتمام الطلب. تحقق من البيانات وحاول مجدداً."); } finally { setBusy(false); }
  }
  async function google() { setBusy(true); setMessage(""); try { const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: authCallbackUrl(next) } }); if (error) throw error; } catch { setMessage("تعذر إكمال الدخول عبر Google. حاول مرة أخرى أو سجّل الدخول بالحساب نفسه."); setBusy(false); } }
  const title = mode === "login" ? "مرحباً بعودتك" : mode === "register" ? "أنشئ حساباً جديداً" : "استعادة كلمة المرور";
  return <section className="mx-auto w-full max-w-md px-4 py-10"><div className="rounded-3xl border border-[var(--line)] bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-bold text-[#749a37]">حساب متجرك</p><h1 className="mt-1 text-2xl font-black">{title}</h1><p className="mt-2 text-sm text-[var(--muted)]">{mode === "login" ? "سجّل الدخول لمتابعة طلباتك وقائمة المفضلة." : mode === "register" ? "أنشئ حساباً للتسوق ومتابعة طلباتك." : "أدخل بريدك الإلكتروني لإرسال رابط الاستعادة."}</p><form onSubmit={submit} className="mt-6 grid gap-4">{mode === "register" ? <label className="grid gap-1.5 text-sm font-bold">الاسم<input name="full_name" required maxLength={100} autoComplete="name" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label> : null}<label className="grid gap-1.5 text-sm font-bold">البريد الإلكتروني<input type="email" name="email" required autoComplete="email" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label>{mode !== "reset" ? <label className="grid gap-1.5 text-sm font-bold">كلمة المرور<input type="password" name="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label> : null}<button disabled={busy} className="mt-1 rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white disabled:opacity-60">{busy ? "جارٍ الإرسال…" : mode === "login" ? "تسجيل الدخول" : mode === "register" ? "إنشاء الحساب" : "إرسال رابط الاستعادة"}</button></form>{mode !== "reset" ? <><div className="my-3 flex items-center gap-3 text-xs text-[var(--muted)]"><span className="h-px flex-1 bg-[var(--line)]" />أو<span className="h-px flex-1 bg-[var(--line)]" /></div><button type="button" disabled={busy} onClick={google} className="w-full rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold disabled:opacity-60">{mode === "register" ? "إنشاء حساب باستخدام Google" : "المتابعة باستخدام Google"}</button></> : null}{message ? <p role="status" className="mt-4 rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]">{message}</p> : null}<div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-[var(--muted)]">{mode === "login" ? <><Link href="/reset-password" className="hover:text-[var(--brand-orange)]">نسيت كلمة المرور؟</Link><Link href={`/register?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-orange)]">إنشاء حساب</Link></> : mode === "register" ? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-orange)]">لديك حساب؟ سجل الدخول</Link> : <Link href="/login" className="font-bold text-[var(--brand-orange)]">العودة لتسجيل الدخول</Link>}</div></div></section>;
}
function authCallbackUrl(next: string) {
  const appOrigin = process.env.NODE_ENV === "production"
    ? process.env.NEXT_PUBLIC_APP_URL || location.origin
    : location.origin;
  const callbackUrl = new URL("/auth/callback", appOrigin);
  callbackUrl.searchParams.set("next", next);
  return callbackUrl.toString();
}

