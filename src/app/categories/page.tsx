import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { localized, safeRemoteImage, type Category } from "@/lib/marketplace";
export const metadata: Metadata = { title: "الأقسام", description: "تصفح أقسام المتاجر والمنتجات المتاحة على متجرك.", alternates: { canonical: "/categories" } };
export const dynamic = "force-dynamic";
export default async function CategoriesPage() { const db = await createClient(); const { data, error } = await db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order"); const categories = (data ?? []) as Category[]; return <section className="mx-auto max-w-7xl px-4 py-8 lg:px-8"><h1 className="text-2xl font-black">تسوق حسب القسم</h1><p className="mt-2 text-sm text-[var(--muted)]">اعثر على ما تحتاجه من أقسام المتاجر المتاحة.</p>{error ? <Empty>تعذر تحميل الأقسام الآن.</Empty> : categories.length ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{categories.map(c => <Link key={c.id} href={`/categories/${c.slug}`} className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white transition hover:-translate-y-0.5 hover:shadow-md">{safeRemoteImage(c.image_url) ? <Image src={safeRemoteImage(c.image_url)!} alt="" width={300} height={200} className="aspect-[1.5] w-full object-cover" /> : <div className="grid aspect-[1.5] place-items-center bg-[#eef5df] text-3xl font-black text-[#749a37]">{localized(c.name).slice(0, 1)}</div>}<h2 className="p-3 text-sm font-bold">{localized(c.name)}</h2></Link>)}</div> : <Empty>لا توجد أقسام منشورة بعد.</Empty>}</section>; }
function Empty({ children }: { children: React.ReactNode }) { return <p className="mt-6 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">{children}</p>; }

