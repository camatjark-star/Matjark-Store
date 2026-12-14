import Link from "next/link";
import { StorefrontNavigation } from "./storefront-navigation";
import { BrandLogo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/server";
import { StorefrontFrame } from "./storefront-frame";
import { t } from "@/i18n";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { SocialLinks } from "./social-links";
import type { ThemePreference } from "@/lib/theme";

export async function StorefrontShell({ children, theme }: { children: React.ReactNode; theme: ThemePreference }) {
  let cartCount = 0;
  let signedIn = false;
  let isAdmin = false;
  let isVendor = false;
  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    signedIn = Boolean(user);
    if (user) {
      userId = user.id;
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      isAdmin = profile?.role === "admin" || profile?.role === "super_admin";
      isVendor = profile?.role === "vendor";
      const { data } = await supabase.from("cart_items").select("quantity,carts!inner(user_id)").eq("carts.user_id", user.id);
      cartCount = (data ?? []).reduce((sum, item) => sum + Number(item.quantity ?? 0), 0);
    }
  } catch {
    // Public pages remain usable while the operator completes Supabase setup.
  }
  const header = <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--surface-raised)] shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-4 md:h-[4.75rem] lg:gap-4 lg:px-6 xl:gap-5 xl:px-8">
        <StorefrontNavigation cartCount={cartCount} signedIn={signedIn} isAdmin={isAdmin} isVendor={isVendor} userId={userId} initialTheme={theme} />
        <Link href="/store" aria-label="متجرك الرئيسية" className="shrink-0 rounded-xl transition-opacity hover:opacity-80"><BrandLogo compact /></Link>
        <form action="/search" role="search" className="hidden h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 transition focus-within:border-[var(--brand-orange)] focus-within:bg-[var(--surface-raised)] md:flex">
          <SearchIcon />
          <input name="q" placeholder="ابحث عن منتج أو متجر" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]" aria-label="بحث" />
          <button className="rounded-xl bg-[var(--brand-orange)] px-5 py-2 text-sm font-bold text-white transition hover:brightness-95">بحث</button>
        </form>
        <nav aria-label="روابط المتجر" className="mr-auto hidden shrink-0 items-center gap-0.5 text-[13px] font-bold xl:flex">
          <Link href="/categories" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">الأقسام</Link>
          <Link href="/used-market" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">{t("navigation.usedMarket")}</Link>
          <Link href="/stores" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">المتاجر</Link>
          {isVendor ? (
            <Link href="/merchant" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">لوحة التاجر</Link>
          ) : (
            <Link href="/become-merchant" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">انضم كتاجر</Link>
          )}
          {isAdmin ? <Link href="/admin" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">لوحة الإدارة</Link> : null}
          <Link href={signedIn ? "/account" : "/login"} className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">{signedIn ? "حسابي" : "تسجيل الدخول"}</Link>
          <Link href="/cart" className="relative grid h-10 w-10 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)]" aria-label={`السلة، ${cartCount} منتج`}>
            <ShoppingBagIcon />{cartCount > 0 ? <span className="absolute -left-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--brand-green)] px-1 text-[10px] font-black">{cartCount}</span> : null}
          </Link>
        </nav>
        <div className="hidden md:block"><AppearanceControl initialTheme={theme} compact /></div>
      </div>
      <form action="/search" role="search" className="flex items-center gap-2 border-t border-[var(--line)] bg-[var(--surface-raised)] px-3 py-2.5 sm:px-4 md:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 focus-within:border-[var(--brand-orange)] focus-within:bg-[var(--surface-raised)]">
          <SearchIcon />
          <input name="q" placeholder="ابحث عن منتج أو متجر" className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]" aria-label="بحث" />
        </div>
        <button className="h-10 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white transition hover:brightness-95">بحث</button>
      </form>
    </header>;
  const footer = <footer className="border-t border-[var(--line)] bg-[var(--surface)] px-4 pb-28 pt-10 md:pb-10">
      <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div><BrandLogo compact /><p className="mt-2 max-w-xs text-sm leading-7 text-[var(--muted)]">سوق يجمعك بالمتاجر المحلية في مكان واحد.</p><h2 className="mt-4 text-sm font-bold">تابعنا</h2><div className="mt-2"><SocialLinks /></div></div>
        <FooterGroup title="متجرك" links={[["من نحن","/about"],["اتصل بنا","/contact"],["الأسئلة الشائعة","/faq"],["المتاجر","/stores"]]} />
        <FooterGroup title="المساعدة" links={[["سياسة الخصوصية","/privacy"],["الشروط والأحكام","/terms"],["حسابي","/account"],["الدعم والشكاوى","/account/support"]]} />
        <FooterGroup title="الشركاء" links={[[isVendor ? "لوحة التاجر" : "انضم كتاجر",isVendor ? "/merchant" : "/become-merchant"],["تصفح الأقسام","/categories"],[t("navigation.usedMarket"),"/used-market"]]} />
      </div>
      <p className="mx-auto mt-8 max-w-7xl border-t border-[var(--line)] pt-5 text-xs text-[var(--muted)]">© {new Date().getFullYear()} متجرك Matjark</p>
    </footer>;
  return <StorefrontFrame header={header} footer={footer}>{children}</StorefrontFrame>;
}

function FooterGroup({ title, links }: { title: string; links: [string,string][] }) {
  return <div><h2 className="font-bold">{title}</h2><nav className="mt-3 grid gap-2 text-sm text-[var(--muted)]">{links.map(([label,href])=><Link key={href} href={href} className="hover:text-[var(--brand-orange)]">{label}</Link>)}</nav></div>;
}

function ShoppingBagIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>; }
function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[var(--muted)]" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg>; }
