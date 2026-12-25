import Link from "next/link";
import { StorefrontDesktopAccountLinks, StorefrontNavigation } from "./storefront-navigation";
import { BrandLogo } from "@/components/brand/logo";
import { StorefrontFrame } from "./storefront-frame";
import { t } from "@/i18n";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { SocialLinks } from "./social-links";
import type { ThemePreference } from "@/lib/theme";
import { DEFAULT_PUBLIC_PLATFORM, getPublicPlatformSettings, type PublicPlatformSettings } from "@/lib/seo";
import { StorefrontPartnerFooter } from "./storefront-partner-footer";

export async function StorefrontShell({ children, theme }: { children: React.ReactNode; theme: ThemePreference }) {
  const platform = await getPublicPlatformSettings();
  return <StorefrontShellContent platform={platform} theme={theme}>{children}</StorefrontShellContent>;
}

export function StorefrontShellFallback({ children, theme }: { children: React.ReactNode; theme: ThemePreference }) {
  return <StorefrontShellContent platform={DEFAULT_PUBLIC_PLATFORM} theme={theme}>{children}</StorefrontShellContent>;
}

function StorefrontShellContent({ children, theme, platform }: { children: React.ReactNode; theme: ThemePreference; platform: PublicPlatformSettings }) {
  const header = <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--surface-raised)] shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-4 md:h-[4.75rem] lg:gap-4 lg:px-6 xl:gap-5 xl:px-8">
        <StorefrontNavigation initialTheme={theme} socialLinks={platform.contact} />
        <Link href="/store" aria-label={`${platform.app_name} الرئيسية`} className="shrink-0 rounded-xl transition-opacity hover:opacity-80"><BrandLogo compact src={platform.logo_url} alt={platform.app_name} /></Link>
        <form action="/search" role="search" className="hidden h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 transition focus-within:border-[var(--brand-orange)] focus-within:bg-[var(--surface-raised)] md:flex">
          <SearchIcon />
          <input name="q" placeholder="ابحث عن منتج أو متجر" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]" aria-label="بحث" />
          <button className="rounded-xl bg-[var(--brand-orange)] px-5 py-2 text-sm font-bold text-white transition hover:brightness-95">بحث</button>
        </form>
        <nav aria-label="روابط المتجر" className="mr-auto hidden shrink-0 items-center gap-0.5 text-[13px] font-bold xl:flex">
          <Link href="/categories" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">الأقسام</Link>
          <Link href="/used-market" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">{t("navigation.usedMarket")}</Link>
          <Link href="/stores" className="rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]">المتاجر</Link>
          <StorefrontDesktopAccountLinks />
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
        <div><BrandLogo compact src={platform.logo_url} alt={platform.app_name} /><p className="mt-2 max-w-xs text-sm leading-7 text-[var(--muted)]">{platform.description}</p><h2 className="mt-4 text-sm font-bold">تابعنا</h2><div className="mt-2"><SocialLinks links={platform.contact} /></div></div>
        <FooterGroup title={platform.app_name} links={[["من نحن","/about"],["اتصل بنا","/contact"],["الأسئلة الشائعة","/faq"],["المتاجر","/stores"]]} />
        <FooterGroup title="المساعدة" links={[["سياسة الخصوصية","/privacy"],["الشروط والأحكام","/terms"],["حسابي","/account"],["الدعم والشكاوى","/account/support"]]} />
        <StorefrontPartnerFooter title="الشركاء" />
      </div>
      <p className="mx-auto mt-8 max-w-7xl border-t border-[var(--line)] pt-5 text-xs text-[var(--muted)]">© {new Date().getFullYear()} {platform.app_name}</p>
    </footer>;
  return <StorefrontFrame header={header} footer={footer}>{children}</StorefrontFrame>;
}

function FooterGroup({ title, links }: { title: string; links: [string,string][] }) {
  return <div><h2 className="font-bold">{title}</h2><nav className="mt-3 grid gap-2 text-sm text-[var(--muted)]">{links.map(([label,href])=><Link key={href} href={href} className="hover:text-[var(--brand-orange)]">{label}</Link>)}</nav></div>;
}

function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[var(--muted)]" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg>; }
