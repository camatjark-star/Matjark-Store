"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { createAuthCallbackUrl, safeAuthDestination } from "@/lib/auth-redirect";
import { appRoutes } from "@/lib/app-origins";
import { isValidContactPhone, normalizeContactPhone } from "@/lib/phone";
import { clearInvalidStorefrontSession, isInvalidRefreshTokenError } from "@/lib/supabase/auth-errors";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export function AuthForm({ mode }: { mode: "login" | "register" | "reset" }) {
  const router = useRouter(); const params = useSearchParams(); const [busy, setBusy] = useState(false); const [phoneSaveFailed, setPhoneSaveFailed] = useState(false); const [message, setMessage] = useState(
    params.get("auth") === "google_failed" ? "تعذر إكمال تسجيل الدخول عبر Google. حاول مرة أخرى."
      : params.get("auth") === "recovery_failed" ? "انتهت صلاحية رابط الاستعادة أو تعذر التحقق منه. اطلب رابطاً جديداً."
        : "",
  );
  const next = safeAuthDestination(params.get("next"), appRoutes.store);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setPhoneSaveFailed(false);
    try {
      const form = new FormData(event.currentTarget);
      const email = String(form.get("email") || "").trim().toLowerCase();
      const password = String(form.get("password") || "");
      const db = createClient();
      if (mode === "reset") { const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: createAuthCallbackUrl(appRoutes.updatePassword) }); if (error) throw error; setMessage("إذا كان البريد مسجلاً، ستصلك رسالة لاستعادة كلمة المرور."); return; }
      if (mode === "register") {
        const fullName = String(form.get("full_name") || "").trim();
        const phone = normalizeContactPhone(String(form.get("phone") || ""));
        if (fullName.length < 2) { setMessage("أدخل اسمًا صحيحًا لإكمال التسجيل."); return; }
        if (!isValidContactPhone(phone)) { setMessage("أدخل رقم هاتف صحيحًا من 7 إلى 15 رقمًا."); return; }

        const { data, error } = await db.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, phone },
            emailRedirectTo: createAuthCallbackUrl(next),
          },
        });
        if (error) throw error;
        if (!data.user) throw new Error("signup_user_missing");
        if (!data.session) {
          setMessage("تم إنشاء الحساب. راجع بريدك لتأكيده، ثم سجّل الدخول.");
          return;
        }

        const { data: profile, error: profileError } = await db.from("profiles")
          .update({ full_name: fullName, phone })
          .eq("id", data.user.id)
          .select("id")
          .maybeSingle();
        if (profileError || !profile) {
          console.error("New account profile contact details could not be saved.", { code: profileError?.code ?? "profile_not_found" });
          setPhoneSaveFailed(true);
          setMessage("تم إنشاء الحساب والدخول، لكن تعذر حفظ رقم الهاتف في الملف الشخصي. أعد حفظه من ملفك الشخصي.");
          return;
        }

        router.replace(next);
        router.refresh();
        return;
      }
      const { error } = await db.auth.signInWithPassword({ email, password }); if (error) throw error; router.replace(next); router.refresh();
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (code === "user_already_exists" || code === "email_exists") setMessage("هذا البريد مسجل بالفعل. سجّل الدخول أو استخدم بريدًا آخر.");
      else if (code === "weak_password") setMessage("اختر كلمة مرور أقوى لا تقل عن 8 أحرف.");
      else if (code === "invalid_email") setMessage("تحقق من صحة البريد الإلكتروني.");
      else if (code === "signup_disabled") setMessage("التسجيل متوقف حاليًا. حاول لاحقًا أو تواصل مع الدعم.");
      else if (mode === "login") setMessage("تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وحاول مجددًا.");
      else if (mode === "reset") setMessage("تعذر إرسال رابط الاستعادة الآن. تحقق من البريد وحاول مجددًا.");
      else setMessage("تعذر إنشاء الحساب الآن. تحقق من اتصالك وحاول مجددًا.");
    } finally { setBusy(false); }
  }
  async function google() {
    setBusy(true);
    setMessage("");
    try {
      const db = createClient();
      const { data: { session }, error: sessionError } = await db.auth.getSession();
      if (sessionError && isInvalidRefreshTokenError(sessionError)) {
        clearInvalidStorefrontSession();
        await db.auth.signOut({ scope: "local" }).catch(() => undefined);
      } else if (sessionError) {
        throw sessionError;
      } else if (session) {
        await db.auth.signOut({ scope: "local" });
      }
      const { error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: createAuthCallbackUrl(next) },
      });
      if (error) throw error;
    } catch (error) {
      console.error("Could not start Google OAuth.", getSafeErrorDetails(error));
      setMessage("تعذر إكمال الدخول عبر Google. حاول مرة أخرى أو سجّل الدخول بالحساب نفسه.");
      setBusy(false);
    }
  }
  const title = mode === "login" ? "مرحباً بعودتك" : mode === "register" ? "أنشئ حساباً جديداً" : "استعادة كلمة المرور";
  return <section className="mx-auto w-full max-w-md px-4 py-10"><div className="rounded-3xl border border-[var(--line)] bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-bold text-[#749a37]">حساب متجرك</p><h1 className="mt-1 text-2xl font-black">{title}</h1><p className="mt-2 text-sm text-[var(--muted)]">{mode === "login" ? "سجّل الدخول لمتابعة طلباتك وقائمة المفضلة." : mode === "register" ? "أنشئ حساباً للتسوق ومتابعة طلباتك." : "أدخل بريدك الإلكتروني لإرسال رابط الاستعادة."}</p><form onSubmit={submit} className="mt-6 grid gap-4">{mode === "register" ? <label className="grid gap-1.5 text-sm font-bold">الاسم<input name="full_name" required maxLength={100} autoComplete="name" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label> : null}<label className="grid gap-1.5 text-sm font-bold">البريد الإلكتروني<input type="email" name="email" required autoComplete="email" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label>{mode === "register" ? <label className="grid gap-1.5 text-sm font-bold">رقم الهاتف<input name="phone" type="tel" inputMode="tel" dir="ltr" required maxLength={30} autoComplete="tel" placeholder="مثال: +2010 1234 5678" className="rounded-xl border border-[var(--line)] px-3 py-3 text-left font-normal outline-none focus:border-[var(--brand-orange)]" /></label> : null}{mode !== "reset" ? <label className="grid gap-1.5 text-sm font-bold">كلمة المرور<input type="password" name="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label> : null}<button disabled={busy} className="mt-1 rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white disabled:opacity-60">{busy ? "جارٍ الإرسال…" : mode === "login" ? "تسجيل الدخول" : mode === "register" ? "إنشاء الحساب" : "إرسال رابط الاستعادة"}</button></form>{mode !== "reset" ? <><div className="my-3 flex items-center gap-3 text-xs text-[var(--muted)]"><span className="h-px flex-1 bg-[var(--line)]" />أو<span className="h-px flex-1 bg-[var(--line)]" /></div><button type="button" disabled={busy} onClick={google} className="w-full rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold disabled:opacity-60">{mode === "register" ? "إنشاء حساب باستخدام Google" : "المتابعة باستخدام Google"}</button></> : null}{message ? <p role="status" className="mt-4 rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]">{message}</p> : null}{phoneSaveFailed ? <Link href="/account/profile" className="mt-2 inline-flex text-sm font-bold text-[var(--brand-orange)]">فتح الملف الشخصي</Link> : null}<div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-[var(--muted)]">{mode === "login" ? <><Link href="/reset-password" className="hover:text-[var(--brand-orange)]">نسيت كلمة المرور؟</Link><Link href={`/register?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-orange)]">إنشاء حساب</Link></> : mode === "register" ? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-bold text-[var(--brand-orange)]">لديك حساب؟ سجل الدخول</Link> : <Link href="/login" className="font-bold text-[var(--brand-orange)]">العودة لتسجيل الدخول</Link>}</div></div></section>;
}

