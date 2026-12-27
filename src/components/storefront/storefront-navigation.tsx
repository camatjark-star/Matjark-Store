"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Heart, Home, LayoutDashboard, ListTree, Menu, UserRound, X, ClipboardList, Settings, Store, LogOut, BookOpen, FileText, ShieldCheck, Phone, CircleHelp, Tag } from "lucide-react";
import { NotificationBell } from "./notification-bell";
import { CartLink } from "./cart-link";
import { t } from "@/i18n";
import { AppearanceControl } from "@/components/theme/appearance-control";
import type { ThemePreference } from "@/lib/theme";
import { SocialLinks } from "./social-links";
import { useStorefrontSession } from "./storefront-session";
import { appOrigins, appRoutes } from "@/lib/app-origins";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

const items = [
  { href: "/store", label: "الرئيسية", Icon: Home },
  { href: "/categories", label: "الأقسام", Icon: ListTree },
  { href: "/used-market", label: t("navigation.usedMarket"), Icon: Tag, center: true },
  { href: "/account/orders", label: "طلباتي", Icon: ClipboardList },
  { href: "/account", label: "حسابي", Icon: UserRound },
];

export function StorefrontDesktopAccountLinks() {
  const { loaded, userId, isAdmin, isVendor, isDriver } = useStorefrontSession();
  if (!loaded) return <span aria-label="جارٍ تحميل الحساب" role="status" className="mx-3 h-5 w-28 animate-pulse rounded bg-[var(--surface-muted)]"/>;
  return <>
    {isVendor ? <a href={`${appOrigins.control}${appRoutes.controlMerchant}`} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">لوحة التاجر</a> : <a href={`${appOrigins.control}${appRoutes.controlMerchantApplication}`} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">انضم كتاجر</a>}
    {isDriver ? <a href={`${appOrigins.driver}${appRoutes.driverPortal}`} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">بوابة السائق</a> : <a href={`${appOrigins.driver}${appRoutes.driverRegistration}`} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">التقديم كسائق</a>}
    {isAdmin ? <a href={`${appOrigins.control}${appRoutes.controlAdmin}`} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">لوحة الإدارة</a> : null}
    <Link href={userId ? appRoutes.account : appRoutes.login} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">{userId ? "حسابي" : "تسجيل الدخول"}</Link>
  </>;
}

export function StorefrontNavigation({ initialTheme, socialLinks }: { initialTheme: ThemePreference; socialLinks?: { facebook: string; instagram: string; tiktok: string } }) {
  const pathname = usePathname();
  const router = useRouter();
  const { loaded, userId, isAdmin, isVendor, isDriver } = useStorefrontSession();
  const signedIn = Boolean(userId);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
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

  const visible = !pathname.startsWith("/login") && !pathname.startsWith("/register") && !pathname.startsWith("/reset-password") && !pathname.startsWith("/account/update-password");
  const active = (href: string) => {
    if (href === "/store") return pathname === "/store" || pathname === "/";
    if (href === "/account") return pathname === href || pathname.startsWith("/account/") && !pathname.startsWith("/account/orders");
    return pathname === href || pathname.startsWith(`${href}/`);
  };
  async function signOut() {
    setBusy(true);
    setAuthMessage("");
    let signedOut = false;
    try {
      const { createClient } = await import("@/lib/supabase/browser");
      const { error } = await createClient().auth.signOut({ scope: "local" });
      signedOut = true;
      if (error) {
        console.error("The storefront session ended locally but Supabase could not revoke its refresh token.", getSafeErrorDetails(error));
        setAuthMessage("تم تسجيل الخروج من هذا المتجر، لكن تعذر الاتصال بخدمة المصادقة.");
      }
      router.replace(appRoutes.store);
      router.refresh();
    } catch (error) {
      console.error("Could not sign out from the storefront session.", getSafeErrorDetails(error));
      setAuthMessage("تعذر تسجيل الخروج الآن. حاول مرة أخرى.");
    } finally {
      setBusy(false);
      if (signedOut) setOpen(false);
    }
  }

  const drawer = drawerOpen ? createPortal(
    <div className="fixed inset-0 z-[9999] xl:hidden">
      <button type="button" aria-label="إغلاق القائمة" className="absolute inset-0 h-full w-full bg-black/50" onClick={() => setOpen(false)} />
      <aside dir="rtl" role="dialog" aria-modal="true" aria-label="قائمة المتجر" className="absolute bottom-0 right-0 top-0 flex h-[100dvh] max-h-[100dvh] w-[min(21rem,88vw)] flex-col overflow-hidden border-l border-[var(--line)] bg-[var(--surface-raised)] p-5 text-[var(--ink)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] pb-4"><div><p className="text-lg font-black">Matjark</p><p className="text-xs font-bold text-[var(--muted)]">قائمة المتجر</p></div><button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[var(--surface)]"><X /></button></div>
        <div className="mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y">
          <div className="rounded-2xl bg-[var(--surface)] p-4"><p className="font-bold">{!loaded ? "جارٍ التحقق من الحساب" : signedIn ? "مرحباً بعودتك" : "أهلاً بك في متجرك"}</p>{loaded ? <Link href={signedIn ? "/account" : "/login"} onClick={() => setOpen(false)} className="mt-2 inline-flex text-sm font-bold text-[var(--brand-orange)]">{signedIn ? "الملف الشخصي" : "تسجيل الدخول أو إنشاء حساب"}</Link> : <span aria-hidden="true" className="mt-3 block h-4 w-28 animate-pulse rounded bg-[var(--surface-muted)]"/>}</div>
          <div className="mt-3"><AppearanceControl initialTheme={initialTheme} /></div>
          <nav aria-label="روابط المتجر" className="mt-4 grid gap-1">{[{ label: "الرئيسية", href: appRoutes.store, Icon: Home }, { label: t("navigation.categories"), href: "/categories", Icon: ListTree }, { label: t("navigation.usedMarket"), href: "/used-market", Icon: Tag }, { label: "المتاجر", href: "/stores", Icon: Store }, { label: "طلباتي", href: "/account/orders", Icon: ClipboardList }, { label: "المفضلة", href: "/favorites", Icon: Heart }, ...(loaded && signedIn ? [{ label: "إعلاناتي", href: "/used-market/my-listings", Icon: Tag }, { label: "استفساراتي", href: "/used-market/inquiries", Icon: ClipboardList }] : []), { label: "الإعدادات", href: "/account/profile", Icon: Settings }, ...(loaded ? [isDriver ? { label: "بوابة السائق", href: `${appOrigins.driver}${appRoutes.driverPortal}`, Icon: UserRound } : { label: "التقديم كسائق", href: `${appOrigins.driver}${appRoutes.driverRegistration}`, Icon: UserRound }, isVendor ? { label: "لوحة التاجر", href: `${appOrigins.control}${appRoutes.controlMerchant}`, Icon: Store } : { label: "انضم كتاجر", href: `${appOrigins.control}${appRoutes.controlMerchantApplication}`, Icon: Store }, ...(isAdmin ? [{ label: "لوحة الإدارة", href: `${appOrigins.control}${appRoutes.controlAdmin}`, Icon: LayoutDashboard }] : [])] : [])].map(({ label, href, Icon }) => href.startsWith("http") ? <a key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold hover:bg-[var(--surface)]"><Icon size={18} />{label}</a> : <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold hover:bg-[var(--surface)]"><Icon size={18} />{label}</Link>)}</nav>
          <div className="mt-5 border-t border-[var(--line)] pt-3"><p className="px-3 pb-1 text-xs font-extrabold text-[var(--muted)]">معلومات ومساعدة</p><nav aria-label="معلومات ومساعدة" className="grid gap-1">{[{ label: "من نحن", href: "/about", Icon: BookOpen }, { label: "اتصل بنا", href: "/contact", Icon: Phone }, { label: "الأسئلة الشائعة", href: "/faq", Icon: CircleHelp }, { label: "الشروط والأحكام", href: "/terms", Icon: FileText }, { label: "سياسة الخصوصية", href: "/privacy", Icon: ShieldCheck }].map(({ label, href, Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"><Icon size={17} />{label}</Link>)}</nav></div>
          <div className="mt-5 border-t border-[var(--line)] pt-4"><p className="px-1 pb-3 text-xs font-extrabold text-[var(--muted)]">تابع متجرك</p><SocialLinks variant="cards" links={socialLinks} /></div>
          <div className="mt-3 border-t border-[var(--line)] pt-2">{loaded && signedIn ? <button type="button" disabled={busy} onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-red-600"><LogOut size={18} />{busy ? "جارٍ تسجيل الخروج" : "تسجيل الخروج"}</button> : null}{authMessage ? <p role="alert" className="mt-2 px-3 text-xs text-red-700">{authMessage}</p> : null}</div>
        </div>
      </aside>
    </div>, document.body,
  ) : null;

  return <>
    {authMessage ? <p role="status" aria-live="polite" className="fixed bottom-20 left-4 z-[10000] max-w-sm rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] p-3 text-sm text-[var(--muted)] shadow-lg md:bottom-4">{authMessage}</p> : null}
    <button type="button" onClick={() => { setOpenedOnPath(pathname); setOpen(true); }} aria-label="فتح القائمة" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--line)] text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)] xl:hidden"><Menu size={20} /></button>
    <nav aria-label="التنقل الرئيسي" style={{ display: visible ? undefined : "none", gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} className="storefront-mobile-nav fixed inset-x-0 bottom-0 z-40 grid h-[68px] border-t border-[var(--line)] bg-[var(--surface-raised)]/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_26px_rgba(25,31,38,.12)] backdrop-blur-xl md:hidden">
      {items.map(({ href, label, Icon, center }) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} data-center={center ? "true" : undefined} className={`group relative flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] leading-none transition-colors ${active(href) && !center ? "font-extrabold text-[var(--brand-orange)]" : "font-semibold text-[var(--muted)]"} ${center ? "active:scale-95 motion-reduce:transition-none" : ""}`}>
        {center ? (
          <span className={`absolute top-[-20px] grid h-[52px] w-[52px] place-items-center rounded-[18px] border-4 border-[var(--surface-raised)] bg-[var(--used-market-accent)] text-[var(--ink)] shadow-[0_8px_22px_rgba(111,157,24,.28)] transition-transform duration-200 group-active:scale-90 motion-reduce:transition-none ${active(href) ? "scale-100" : "scale-[0.96]"}`}>
            <Icon size={25} strokeWidth={2.2} />
          </span>
        ) : (
          <span className="grid h-6 place-items-center"><Icon size={20} strokeWidth={active(href) ? 2.4 : 1.9} /></span>
        )}
        <span className={center ? "mt-auto mb-1 whitespace-nowrap text-[9px] font-black leading-3 text-[var(--ink)]" : "max-w-full truncate"}>{label}</span>
      </Link>)}
    </nav>
    <div style={{ display: visible ? undefined : "none" }} className="order-last flex h-11 w-[5.5rem] shrink-0 items-center justify-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-1 md:h-auto md:w-auto md:rounded-none md:border-0 md:border-r md:bg-transparent md:pr-2 md:pl-0">{!loaded ? <span aria-label="جارٍ تحميل الحساب" role="status" className="h-8 w-8 animate-pulse rounded-xl bg-[var(--surface-muted)]"/> : signedIn ? <NotificationBell userId={userId} /> : <Link href="/login" aria-label="سجل الدخول للاطلاع على الإشعارات" title="الإشعارات" className="grid h-10 w-10 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]"><Bell size={20} /></Link>}<CartLink userId={loaded ? userId : null} initialCount={0}/></div>
    {drawer}
  </>;
}
