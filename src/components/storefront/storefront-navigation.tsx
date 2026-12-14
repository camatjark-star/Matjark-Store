"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Heart, Home, LayoutDashboard, ListTree, Menu, ShoppingBag, UserRound, X, ClipboardList, Settings, Store, LogOut, BookOpen, FileText, ShieldCheck, Phone, CircleHelp, Tag } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { NotificationBell } from "./notification-bell";
import { t } from "@/i18n";
import { AppearanceControl } from "@/components/theme/appearance-control";
import type { ThemePreference } from "@/lib/theme";
import { SocialLinks } from "./social-links";

const items = [
  { href: "/", label: "الرئيسية", Icon: Home },
  { href: "/categories", label: "الأقسام", Icon: ListTree },
  { href: "/used-market", label: t("navigation.usedMarket"), Icon: Tag },
  { href: "/cart", label: "السلة", Icon: ShoppingBag },
  { href: "/account", label: "حسابي", Icon: UserRound },
];

export function StorefrontNavigation({ cartCount, signedIn, isAdmin, isVendor, userId, initialTheme }: { cartCount: number; signedIn: boolean; isAdmin: boolean; isVendor: boolean; userId: string | null; initialTheme: ThemePreference }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openedOnPath, setOpenedOnPath] = useState(pathname);
  const drawerOpen = open && openedOnPath === pathname;

  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", esc); };
  }, [drawerOpen]);

  const visible = !pathname.startsWith("/login") && !pathname.startsWith("/register") && !pathname.startsWith("/reset-password") && !pathname.startsWith("/admin") && !pathname.startsWith("/merchant") && !pathname.startsWith("/account/update-password");
  const active = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  async function signOut() { setBusy(true); try { await createClient().auth.signOut(); router.replace("/"); router.refresh(); } finally { setBusy(false); setOpen(false); } }

  const drawer = drawerOpen ? createPortal(
    <div className="fixed inset-0 z-[9999] lg:hidden">
      <button type="button" aria-label="إغلاق القائمة" className="absolute inset-0 h-full w-full bg-black/50" onClick={() => setOpen(false)} />
      <aside dir="rtl" role="dialog" aria-modal="true" aria-label="قائمة المتجر" className="absolute bottom-0 right-0 top-0 flex h-[100dvh] max-h-[100dvh] w-[min(21rem,88vw)] flex-col overflow-hidden border-l border-[var(--line)] bg-white p-5 text-[var(--ink)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] pb-4"><div><p className="text-lg font-black">Matjark</p><p className="text-xs font-bold text-[var(--muted)]">قائمة المتجر</p></div><button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[var(--surface)]"><X /></button></div>
        <div className="mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y">
          <div className="rounded-2xl bg-[var(--surface)] p-4"><p className="font-bold">{signedIn ? "مرحباً بعودتك" : "أهلاً بك في متجرك"}</p><Link href={signedIn ? "/account" : "/login"} onClick={() => setOpen(false)} className="mt-2 inline-flex text-sm font-bold text-[var(--brand-orange)]">{signedIn ? "الملف الشخصي" : "تسجيل الدخول أو إنشاء حساب"}</Link></div>
          <div className="mt-3"><AppearanceControl initialTheme={initialTheme} /></div>
          <nav aria-label="روابط المتجر" className="mt-4 grid gap-1">{[{ label: t("navigation.categories"), href: "/categories", Icon: ListTree }, { label: t("navigation.usedMarket"), href: "/used-market", Icon: Tag }, { label: "المتاجر", href: "/stores", Icon: Store }, { label: "طلباتي", href: "/account/orders", Icon: ClipboardList }, { label: "المفضلة", href: "/favorites", Icon: Heart }, ...(signedIn ? [{ label: "إعلاناتي", href: "/used-market/my-listings", Icon: Tag }, { label: "استفساراتي", href: "/used-market/inquiries", Icon: ClipboardList }] : []), { label: "الإعدادات", href: "/account/profile", Icon: Settings }, { label: isVendor ? "لوحة التاجر" : "انضم كتاجر", href: isVendor ? "/merchant" : "/become-merchant", Icon: Store }, ...(isAdmin ? [{ label: "لوحة الإدارة", href: "/admin", Icon: LayoutDashboard }] : [])].map(({ label, href, Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold hover:bg-[var(--surface)]"><Icon size={18} />{label}</Link>)}</nav>
          <div className="mt-5 border-t border-[var(--line)] pt-3"><p className="px-3 pb-1 text-xs font-extrabold text-[var(--muted)]">معلومات ومساعدة</p><nav aria-label="معلومات ومساعدة" className="grid gap-1">{[{ label: "من نحن", href: "/about", Icon: BookOpen }, { label: "اتصل بنا", href: "/contact", Icon: Phone }, { label: "الأسئلة الشائعة", href: "/faq", Icon: CircleHelp }, { label: "الشروط والأحكام", href: "/terms", Icon: FileText }, { label: "سياسة الخصوصية", href: "/privacy", Icon: ShieldCheck }].map(({ label, href, Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"><Icon size={17} />{label}</Link>)}</nav></div>
          <div className="mt-5 border-t border-[var(--line)] pt-4"><p className="px-1 pb-3 text-xs font-extrabold text-[var(--muted)]">تابع متجرك</p><SocialLinks variant="cards" /></div>
          <div className="mt-3 border-t border-[var(--line)] pt-2">{signedIn ? <button type="button" disabled={busy} onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-red-600"><LogOut size={18} />{busy ? "جارٍ تسجيل الخروج" : "تسجيل الخروج"}</button> : null}</div>
        </div>
      </aside>
    </div>, document.body,
  ) : null;

  return <>
    <button type="button" onClick={() => { setOpenedOnPath(pathname); setOpen(true); }} aria-label="فتح القائمة" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--line)] text-[var(--ink)] lg:hidden"><Menu size={19} /></button>
    <nav aria-label="التنقل الرئيسي" style={{ display: visible ? undefined : "none", gridTemplateColumns: `repeat(${items.length + (isAdmin ? 1 : 0) + (signedIn ? 1 : 0)}, minmax(0, 1fr))` }} className={`safe-bottom fixed inset-x-0 bottom-0 z-40 grid border-t border-[var(--line)] bg-white/95 px-1 pt-2 shadow-[0_-5px_22px_rgba(25,31,38,.06)] backdrop-blur md:hidden`}>
      {[...items, ...(isAdmin ? [{ href: "/admin", label: "الإدارة", Icon: LayoutDashboard }] : [])].map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={`relative flex min-h-12 flex-col items-center gap-0.5 text-[10px] ${active(href) ? "font-extrabold text-[var(--brand-orange)]" : "text-[var(--muted)]"}`}><span className="relative"><Icon size={20} />{href === "/cart" && cartCount > 0 ? <span className="absolute -left-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--brand-green)] px-1 text-[9px] font-black">{cartCount}</span> : null}</span><span>{label}</span></Link>)}{signedIn ? <div className="flex min-h-12 items-center justify-center"><NotificationBell userId={userId} placement="bottom" /></div> : null}
    </nav>
    <div className={`order-last shrink-0 border-r border-[var(--line)] pr-2 ${visible ? "hidden md:block" : "hidden"}`}><NotificationBell userId={userId} /></div>
    {drawer}
  </>;
}
