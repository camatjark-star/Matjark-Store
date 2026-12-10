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

        <div className="relative grid h-36 w-full place-items-center">
          <span className="loading-logo relative block aspect-[14/5] w-48 sm:w-56">
            <Image
              src="/brand/logo-full.png"
              alt="متجرك"
              fill
              sizes="(max-width: 640px) 192px, 224px"
              priority
              className="object-contain opacity-30 grayscale"
            />
            <span aria-hidden="true" className="loading-logo-reveal" />
          </span>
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
