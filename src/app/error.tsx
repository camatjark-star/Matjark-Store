"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main dir="rtl" className="mx-auto grid min-h-[60vh] max-w-xl place-items-center px-4 text-center">
    <div><div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-orange-50 text-2xl text-[var(--brand-orange)]">!</div><h1 className="mt-4 text-2xl font-bold">تعذر تحميل هذه الصفحة</h1><p className="mt-2 text-sm leading-7 text-[var(--muted)]">حدث خطأ مؤقت. حاول مرة أخرى بعد قليل.</p><button onClick={reset} className="mt-5 rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white">إعادة المحاولة</button></div>
  </main>;
}
