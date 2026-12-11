import type { Metadata } from "next";
import Link from "next/link";
import { WelcomeHero } from "@/components/storefront/welcome-hero";

export const metadata: Metadata = {
  title: { absolute: "متجرك | Matjark" },
  description: "اكتشف متاجر ومنتجات محلية وتسوّق بسهولة من مكان واحد.",
  alternates: { canonical: "/" },
  verification: { google: "3hbSzkVckMTl7icKq0uh8BE_YjgfEM_YHbteszl5KtY" },
};

export default function LandingPage() {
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
        <WelcomeHero />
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
