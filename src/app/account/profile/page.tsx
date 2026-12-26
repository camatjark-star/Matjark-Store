import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createAddress, updateProfile } from "@/app/actions";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { AddressLocationFields } from "@/components/maps/address-location-fields";
import { getThemePreference } from "@/lib/theme";

export const metadata: Metadata = { title: "الملف الشخصي", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ db, user }, query, theme] = await Promise.all([requireUser(), searchParams, getThemePreference()]);
  const [{ data: profile }, { data: addresses }] = await Promise.all([
    db.from("profiles").select("full_name,phone,email").eq("id", user.id).maybeSingle(),
    db.from("addresses").select("id,label,line1,line2,city,phone,is_default").eq("user_id", user.id).order("is_default", { ascending: false }),
  ]);
  return <section className="mx-auto max-w-3xl px-4 py-8">
    <h1 className="text-2xl font-black">الملف الشخصي</h1>
    <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] p-4"><div><h2 className="font-extrabold">المظهر</h2><p className="mt-1 text-xs text-[var(--muted)]">احفظ اختيارك على هذا الجهاز.</p></div><AppearanceControl initialTheme={theme}/></section>
    {query.saved ? <p role="status" className="mt-4 rounded-xl bg-[var(--accent-soft)] p-3 text-sm">تم تحديث البيانات.</p> : null}
    {query.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">{query.error === "phone" ? "أدخل رقم هاتف صحيحًا مع العنوان." : query.error === "save" ? "تعذر حفظ بيانات الملف الشخصي." : "تعذر حفظ العنوان. تحقق من بياناته وحاول مرة أخرى."}</p> : null}
    <form action={updateProfile} className="mt-5 grid gap-4 rounded-2xl border border-[var(--line)] p-5">
      <label className="grid gap-1 text-sm font-bold">الاسم<input name="full_name" defaultValue={profile?.full_name || ""} maxLength={100} className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">البريد<input value={profile?.email || user.email || ""} readOnly className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-3 font-normal text-[var(--muted)]"/></label>
      <label className="grid gap-1 text-sm font-bold">الهاتف<input name="phone" type="tel" defaultValue={profile?.phone || ""} maxLength={30} className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 font-normal"/></label>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white">حفظ التغييرات</button>
    </form>
    <h2 className="mt-8 text-lg font-black">عناوين التوصيل</h2>
    {addresses?.length ? <ul className="mt-3 grid gap-2">{addresses.map((address) => <li key={address.id} className="rounded-xl border border-[var(--line)] p-4 text-sm"><b>{address.label}{address.is_default ? " · الافتراضي" : ""}</b><p className="mt-1 text-[var(--muted)]">{address.line1}{address.line2 ? "، " + address.line2 : ""}، {address.city}</p>{address.phone ? <p className="mt-1" dir="ltr">{address.phone}</p> : <p className="mt-1 text-xs text-[var(--muted)]">لا يوجد رقم هاتف محفوظ لهذا العنوان.</p>}</li>)}</ul> : <p className="mt-2 text-sm text-[var(--muted)]">لم تضف عنواناً بعد.</p>}
    <details className="mt-3 rounded-2xl border border-[var(--line)] p-4"><summary className="cursor-pointer font-bold">إضافة عنوان</summary><form action={createAddress} className="mt-4 grid gap-3"><input type="hidden" name="return_to" value="/account/profile"/><input name="label" required placeholder="اسم العنوان" className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3"/><AddressLocationFields/><input name="line2" placeholder="علامة مميزة" className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3"/><input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" defaultValue={profile?.phone || user.phone || ""} required minLength={7} maxLength={24} placeholder="رقم الهاتف للتواصل على هذا العنوان" aria-label="رقم الهاتف للتواصل على هذا العنوان" className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-3 text-left"/><button className="rounded-xl border border-[var(--line)] px-4 py-3 font-bold">حفظ العنوان</button></form></details>
  </section>;
}
