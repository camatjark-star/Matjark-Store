import Image from "next/image";

export default function Loading() {
  return (
    <main
      className="relative isolate grid min-h-[calc(100svh-8rem)] place-items-center overflow-hidden px-4 py-10"
      aria-busy="true"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/4 h-72 w-72 rounded-full bg-[#9acb35]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-1/4 h-72 w-72 rounded-full bg-[#f7941d]/15 blur-3xl"
      />

      <section
        role="status"
        aria-live="polite"
        className="relative flex w-full max-w-md flex-col items-center rounded-[2rem] border border-white/80 bg-white/75 px-7 py-9 text-center shadow-[0_24px_80px_-32px_rgba(40,42,45,0.22)] backdrop-blur-xl sm:px-12 sm:py-12"
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-10 top-0 h-px bg-gradient-to-l from-transparent via-[#f7941d]/50 to-transparent"
        />

        <div className="relative grid h-48 w-56 place-items-center">
          <span
            aria-hidden="true"
            className="absolute inset-x-8 inset-y-0 rounded-full border border-[#9acb35]/20"
          />
          <span
            aria-hidden="true"
            className="absolute inset-x-8 inset-y-0 animate-spin rounded-full border-[3px] border-transparent border-t-[var(--brand-orange)] motion-reduce:animate-none"
          />
          <span
            aria-hidden="true"
            className="absolute inset-x-12 inset-y-5 rounded-full border border-dashed border-[#f7941d]/20"
          />
          <span className="grid h-28 w-48 place-items-center rounded-[1.75rem] bg-white shadow-[0_12px_36px_-16px_rgba(247,148,29,0.55)] ring-1 ring-black/[0.03]">
            <Image
              src="/brand/logo-full.png"
              alt="متجرك"
              width={240}
              height={100}
              priority
              className="h-auto w-40 object-contain sm:w-44"
            />
          </span>
          <span
            aria-hidden="true"
            className="absolute right-10 top-6 h-3 w-3 rounded-full border-2 border-white bg-[var(--brand-green)] shadow-sm"
          />
        </div>

        <h1 className="mt-4 text-sm font-bold text-[var(--muted)]">
          جارٍ تجهيز متجرك لك
        </h1>
        <p className="mt-1 text-xs text-[var(--muted)]">
          لحظات ونبدأ رحلة تسوّق مميزة
        </p>

        <div
          aria-hidden="true"
          className="mt-7 h-1 w-32 overflow-hidden rounded-full bg-[#f7941d]/10"
        >
          <span className="block h-full w-1/2 animate-pulse rounded-full bg-gradient-to-l from-[var(--brand-orange)] to-[var(--brand-green)] motion-reduce:animate-none" />
        </div>
      </section>
    </main>
  );
}
