"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
export function UpdatePasswordForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    const confirm = String(form.get("confirm") || "");
    if (password.length < 8 || password !== confirm) {
      setMessage("تأكد من تطابق كلمتي المرور وأن تكون 8 أحرف على الأقل.");
      setBusy(false);
      return;
    }
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      setMessage("تم تحديث كلمة المرور.");
      router.replace("/account/profile");
      router.refresh();
    } catch (error) {
      console.error("Could not update the authenticated user's password.", getSafeErrorDetails(error));
      setMessage("تعذر تحديث كلمة المرور. أعد فتح رابط الاستعادة وحاول مجدداً.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-5 grid gap-4 rounded-2xl border border-[var(--line)] p-5">
    <label className="grid gap-1.5 text-sm font-bold">كلمة المرور الجديدة<input name="password" type="password" required minLength={8} autoComplete="new-password" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <label className="grid gap-1.5 text-sm font-bold">تأكيد كلمة المرور<input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/></label>
    <button disabled={busy} className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white disabled:opacity-60">{busy ? "جارٍ التحديث…" : "تحديث كلمة المرور"}</button>
    {message ? <p role="status" className="text-sm text-[var(--muted)]">{message}</p> : null}
  </form>;
}

