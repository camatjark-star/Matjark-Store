import Link from "next/link";
export default function NotFound() {
  return <main dir="rtl" className="mx-auto grid min-h-[60vh] max-w-xl place-items-center px-4 text-center"><div><p className="text-5xl font-black text-[var(--brand-green)]">404</p><h1 className="mt-3 text-2xl font-bold">الصفحة غير موجودة</h1><Link href="/store" className="mt-5 inline-flex rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white">العودة للمتجر</Link></div></main>;
}
