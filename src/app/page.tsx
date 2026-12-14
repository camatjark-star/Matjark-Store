import type { Metadata } from "next";
import Link from "next/link";
import { WelcomeHero } from "@/components/storefront/welcome-hero";
import { ArrowLeft, Recycle } from "lucide-react";
import { t } from "@/i18n";
import { getThemePreference } from "@/lib/theme";
import { AppearanceControl } from "@/components/theme/appearance-control";

export const metadata: Metadata = {
  title: { absolute: "متجرك | Matjark" },
  description: "اكتشف متاجر ومنتجات محلية وتسوّق بسهولة من مكان واحد.",
  alternates: { canonical: "/" },
  verification: { google: "3hbSzkVckMTl7icKq0uh8BE_YjgfEM_YHbteszl5KtY" },
};

export default async function LandingPage() {
  const theme = await getThemePreference();
  return (
    <main
      dir="rtl"
      className="relative isolate flex min-h-svh flex-col justify-center overflow-hidden bg-[var(--canvas)] px-4 py-8 sm:px-6 lg:px-8"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-[#9acb35]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-1/4 h-96 w-96 rounded-full bg-[#f7941d]/10 blur-3xl"
      />
      <div className="relative z-10 w-full">
        <div className="mx-auto mb-4 flex max-w-7xl justify-end"><AppearanceControl initialTheme={theme} compact /></div>
        <WelcomeHero />
        <section className="mx-auto mt-5 max-w-7xl rounded-3xl border border-[#e8efda] bg-[#f7faef] px-5 py-5 sm:flex sm:items-center sm:justify-between sm:px-7">
          <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-[#749a37]"><Recycle size={21} /></span><div><h2 className="font-extrabold">{t("usedMarket.homePromoTitle")}</h2><p className="mt-1 text-sm text-[var(--muted)]">{t("usedMarket.homePromoText")}</p></div></div>
          <Link href="/used-market" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-green)] px-4 py-2.5 text-sm font-extrabold text-[#24300e] sm:mt-0">{t("usedMarket.homePromoLink")}<ArrowLeft size={16} /></Link>
        </section>
        <footer className="mt-7 text-center text-xs text-[var(--muted)]">
          © {new Date().getFullYear()} متجرك Matjark
          <span className="mx-2 text-[var(--line)]">|</span>
          <Link href="/store" className="font-bold transition hover:text-[var(--brand-orange)]">
            دخول إلى المتجر
          </Link>
        </footer>
      </div>
    </main>
  );
}
