import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { appOrigins } from "@/lib/app-origins";

export const metadata: Metadata = { title: "حسابي", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const { db, user } = await requireUser();
  const { data } = await db.from("profiles").select("full_name,email,role").eq("id", user.id).maybeSingle();
  const name = data?.full_name || user.email || "عميل متجرك";
  const tiles: Array<[string, string, string]> = [
    ["طلباتي", "/account/orders", "تابع حالة مشترياتك"],
    ["الملف الشخصي", "/account/profile", "بيانات الحساب والعناوين"],
    ["الإشعارات", "/account/notifications", "آخر تحديثات حسابك"],
    ["المفضلة", "/favorites", "المنتجات التي حفظتها"],
    ["إعلاناتي — سوق المستعمل", "/used-market/my-listings", "أدرج منتجاتك الشخصية وتابع مراجعتها"],
    ["استفسارات سوق المستعمل", "/used-market/inquiries", "تابع المحادثات الخاصة بإعلانات السوق"],
    ["الدعم والشكاوى", "/account/support", "تواصل مع فريق الدعم وتابع ردودك"],
    ["طلب التاجر", `${appOrigins.control}/account/merchant-application`, "تابع طلب انضمام متجرك في تطبيق Control"],
  ];
  const roleDestination = data?.role === "admin" || data?.role === "super_admin"
    ? { label: "لوحة الإدارة", href: `${appOrigins.control}/admin`, description: "انتقل إلى تطبيق الإدارة المخصص" }
    : data?.role === "vendor"
      ? { label: "لوحة التاجر", href: `${appOrigins.control}/merchant`, description: "انتقل إلى تطبيق التاجر المخصص" }
      : data?.role === "driver"
        ? { label: "بوابة السائق", href: `${appOrigins.driver}/driver`, description: "انتقل إلى تطبيق السائق المخصص" }
        : null;
  if (!roleDestination) tiles.push(["التقديم كسائق", `${appOrigins.driver}/driver/register`, "افتح نموذج الانضمام في تطبيق السائقين"]);
  return <section className="mx-auto max-w-5xl px-4 py-8">
    <p className="text-xs font-bold text-[#749a37]">حساب متجرك</p>
    <h1 className="mt-1 text-2xl font-black">أهلًا، {name}</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">إدارة الطلبات وبيانات الحساب من مكان واحد.</p>
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tiles.map(([title, href, desc]) => href.startsWith("http") ? <a key={href} href={href} className="rounded-2xl border border-[var(--line)] p-5 transition hover:border-[var(--brand-orange)]"><h2 className="font-extrabold">{title}</h2><p className="mt-1 text-sm text-[var(--muted)]">{desc}</p></a> : <Link key={href} href={href} className="rounded-2xl border border-[var(--line)] p-5 transition hover:border-[var(--brand-orange)]"><h2 className="font-extrabold">{title}</h2><p className="mt-1 text-sm text-[var(--muted)]">{desc}</p></Link>)}{roleDestination ? <a href={roleDestination.href} className="rounded-2xl border border-[var(--brand-orange)] p-5 transition hover:bg-[var(--surface)]"><h2 className="font-extrabold">{roleDestination.label}</h2><p className="mt-1 text-sm text-[var(--muted)]">{roleDestination.description}</p></a> : null}</div>
  </section>;
}

