import { requireAdminPermission } from "@/lib/auth";
import { SettingsEditor } from "@/components/admin/settings-editor";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { getThemePreference } from "@/lib/theme";
export const dynamic = "force-dynamic";
export const metadata = { title: "إعدادات المنصة", robots: { index: false, follow: false } };

export default async function AdminSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; saved?: string; error?: string }> }) {
  const [{ db, profile }, params, theme] = await Promise.all([requireAdminPermission("system.manage"), searchParams, getThemePreference()]);
  const { data, error } = await db.from("app_settings").select("key,value,updated_at").order("key");
  return <>
    <h1 className="text-2xl font-black">إعدادات المنصة</h1>
    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">إعدادات المتجر والدفع والتوصيل محفوظة في قاعدة البيانات. مفاتيح الاعتماد السرية لا تظهر هنا.</p>
    <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] p-4"><div><h2 className="font-extrabold">المظهر</h2><p className="mt-1 text-xs text-[var(--muted)]">تفضيل محلي لهذا الجهاز والحساب.</p></div><AppearanceControl initialTheme={theme}/></section>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحميل الإعدادات. تحقق من اتصال قاعدة البيانات.</p> : <SettingsEditor settings={data ?? []} canEdit={profile.role === "super_admin"} tab={params.tab} saved={params.saved === "1"} error={params.error === "save"} />}
  </>;
}
