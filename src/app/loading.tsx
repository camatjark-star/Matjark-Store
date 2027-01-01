import Image from "next/image";

export default function Loading() {
  return (
    <main
      className="loading-screen relative isolate grid min-h-[calc(100svh-8rem)] place-items-center overflow-hidden px-4 py-10"
      aria-busy="true"
    >
      <div
        aria-hidden="true"
        className="loading-ambient loading-ambient-green pointer-events-none absolute -right-24 top-1/4 h-72 w-72 rounded-full blur-3xl"
      />
      <div
        aria-hidden="true"
        className="loading-ambient loading-ambient-orange pointer-events-none absolute -left-24 bottom-1/4 h-72 w-72 rounded-full blur-3xl"
      />

      <section
        role="status"
        aria-live="polite"
        className="loading-card relative flex w-full max-w-md flex-col items-center rounded-[2rem] border px-7 py-9 text-center backdrop-blur-xl sm:px-12 sm:py-12"
      >
        <div
          aria-hidden="true"
          className="loading-card-accent absolute inset-x-10 top-0 h-px"
        />

        <div className="loading-logo-stage relative grid h-40 w-full place-items-center sm:h-48">
          <span className="loading-logo relative block aspect-square w-36 sm:w-44">
            <Image
              src="/brand/logo-icon.png"
              alt="متجرك"
              fill
              sizes="(max-width: 640px) 144px, 176px"
              loading="eager"
              className="loading-logo-image object-contain"
            />
          </span>
        </div>

        <h1 className="mt-4 text-sm font-bold text-[var(--muted)]">
          جارٍ تجهيز متجرك لتقديم الخدمة لك
        </h1>
        <p className="mt-1 text-xs text-[var(--muted)]">
          لحظات ونبدأ رحلة تسوّق مميزة
        </p>

        <div aria-hidden="true" className="loading-dots mt-7">
          <span className="loading-dot"/>
          <span className="loading-dot"/>
          <span className="loading-dot"/>
        </div>
      </section>
    </main>
  );
}
