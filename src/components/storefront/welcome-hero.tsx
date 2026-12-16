import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Search, Store, Tag } from "lucide-react";

export function WelcomeHero() {
  return (
    <section
      aria-labelledby="welcome-heading"
      className="welcome-hero relative isolate mx-auto mt-5 grid max-w-7xl items-center gap-8 overflow-hidden rounded-[2rem] border border-[#f0e7dc] bg-gradient-to-br from-[#fff8ee] via-white to-[#f2f7e8] px-5 py-7 sm:px-8 sm:py-9 lg:mt-8 lg:grid-cols-2 lg:gap-10 lg:px-12 lg:py-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-[#f7941d]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-1/3 h-72 w-72 rounded-full bg-[#9acb35]/10 blur-3xl"
      />

      <div className="relative z-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#e4edcf] bg-white/80 px-3 py-1.5 text-xs font-extrabold text-[#64852b]">
          <span className="h-2 w-2 rounded-full bg-[var(--brand-green)]" />
          سوق المتاجر المحلية
        </span>
        <h1
          id="welcome-heading"
          className="mt-5 max-w-xl text-3xl font-black leading-[1.35] tracking-tight sm:text-4xl lg:text-[2.8rem]"
        >
          اكتشف متاجر ومنتجات
          <span className="block text-[var(--brand-orange)]">
            تناسب احتياجاتك
          </span>
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--muted)] sm:text-base sm:leading-8">
          تصفّح الأقسام، تعرّف على المتاجر، واكتشف المنتجات والعروض المتاحة في
          مكان واحد.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/store"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-[#f7941d]/20 transition hover:-translate-y-0.5 hover:brightness-95"
          >
            ابدأ التسوق
            <ArrowLeft size={17} aria-hidden="true" />
          </Link>
          <Link
            href="/stores"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white/80 px-5 py-3 text-sm font-extrabold transition hover:border-[var(--brand-green)] hover:bg-white"
          >
            اكتشف المتاجر
            <Store size={17} aria-hidden="true" />
          </Link>
        </div>

        <ul className="mt-7 flex flex-wrap gap-2">
          <li className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-xs font-bold text-[var(--muted)]">
            <Search size={15} className="text-[#749a37]" aria-hidden="true" />
            تصفّح حسب القسم
          </li>
          <li className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-xs font-bold text-[var(--muted)]">
            <Store size={15} className="text-[#749a37]" aria-hidden="true" />
            متاجر متعددة
          </li>
          <li className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-xs font-bold text-[var(--muted)]">
            <Tag size={15} className="text-[var(--brand-orange)]" aria-hidden="true" />
            عروض على المنتجات
          </li>
        </ul>
      </div>

      <div className="relative mx-auto w-full max-w-[32rem]">
        <div
          aria-hidden="true"
          className="absolute -inset-4 rounded-[2.5rem] bg-gradient-to-br from-[#f7941d]/10 to-[#9acb35]/15 blur-xl"
        />
        <div className="relative rounded-[1.75rem] border border-white bg-white/85 p-2 shadow-[0_24px_70px_-35px_rgba(40,42,45,0.3)] sm:p-3">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[1.35rem] bg-[#f8faf5]">
            <Image
              src="/images/branding/app-intro.png"
              alt="رسم توضيحي لمتجر متجرك"
              fill
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 512px"
              className="object-contain p-3 sm:p-5"
            />
          </div>
        </div>
        <div className="absolute -bottom-4 right-3 inline-flex items-center gap-2 rounded-2xl border border-[#edf0e5] bg-white px-3 py-2.5 text-xs font-extrabold shadow-lg shadow-black/5 sm:right-6 sm:px-4">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#fff1df] text-[var(--brand-orange)]">
            <Store size={17} aria-hidden="true" />
          </span>
          اكتشف خياراتك في متجرك
        </div>
      </div>
    </section>
  );
}
