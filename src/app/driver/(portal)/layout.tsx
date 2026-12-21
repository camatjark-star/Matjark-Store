import Link from "next/link";
import { requireDriver } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: { template: "%s | بوابة السائق", default: "بوابة السائق" }, robots: { index: false, follow: false } };

export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireDriver();
  const links = [["الرئيسية", "/driver"], ["الطلبات", "/driver/orders"], ["السجل", "/driver/history"], ["المستحقات", "/driver/earnings"], ["التقييمات", "/driver/ratings"], ["الإشعارات", "/driver/notifications"], ["ملفي", "/driver/profile"]];
  return <div className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-5 sm:pt-7 lg:pb-8" dir="rtl">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#eef5df] p-4 sm:p-5">
      <div><p className="text-xs font-bold text-[#64852e]">بوابة السائق</p><h1 className="mt-1 text-lg font-black">مرحبًا {profile.full_name || "بك"}</h1></div>
      <nav className="hidden flex-wrap gap-1 sm:flex" aria-label="تنقل السائق">{links.map(([label, href]) => <Link key={href} href={href} prefetch={false} className="min-h-10 rounded-xl px-3 py-2 text-sm font-bold text-[var(--muted)] hover:bg-white">{label}</Link>)}</nav>
    </header>
    <main className="min-w-0">{children}</main>
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--line)] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_26px_rgba(25,31,38,.12)] backdrop-blur-xl sm:hidden" aria-label="تنقل السائق للهاتف">
      {[["الرئيسية", "/driver"], ["الطلبات", "/driver/orders"], ["السجل", "/driver/history"], ["المزيد", "/driver/profile"]].map(([label, href]) => <Link key={href} href={href} prefetch={false} className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-bold">{label}</Link>)}
    </nav>
  </div>;
}
