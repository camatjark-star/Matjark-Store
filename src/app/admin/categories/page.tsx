import Image from "next/image";
import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { localized, safeRemoteImage } from "@/lib/marketplace";
import { CategoryEditor, CategoryActions } from "@/components/admin/category-editor";

export const dynamic = "force-dynamic";
export default async function AdminCategoriesPage() {
  const { db } = await requireAdminPermission("catalog.manage");
  const { data, error } = await db.from("categories").select("id,name,slug,image_url,sort_order,is_active,description,default_inventory_mode").order("sort_order").limit(500);
  const { data: storeLinks } = await db.from("vendor_categories").select("category_id").limit(5000);
  const storeCounts = new Map<string, number>(); for (const link of storeLinks ?? []) storeCounts.set(link.category_id, (storeCounts.get(link.category_id) ?? 0) + 1);
  return <><h1 className="text-2xl font-black">الأقسام</h1><p className="mt-2 text-sm text-[var(--muted)]">أدر الأقسام التي تحتوي منتجات المتاجر، وأوقف القسم دون كسر العلاقات عند ارتباطه بمنتجات أو متاجر.</p><section className="mt-5 rounded-2xl border border-[var(--line)] p-4"><h2 className="mb-3 font-extrabold">إضافة قسم</h2><CategoryEditor/></section>{error?<p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل الأقسام.</p>:data?.length?<div className="mt-5 grid gap-3">{data.map(category=><article key={category.id} className="rounded-2xl border border-[var(--line)] p-3 sm:p-4"><div className="mb-3 flex items-center gap-3">{safeRemoteImage(category.image_url)?<Image src={safeRemoteImage(category.image_url)!} alt="" width={56} height={56} className="h-14 w-14 rounded-xl object-cover"/>:<div className="grid h-14 w-14 place-items-center rounded-xl bg-[#eef5df] text-xl font-black text-[#688d2e]">{localized(category.name).slice(0,1)}</div>}<div className="min-w-0 flex-1"><p className="font-extrabold">{localized(category.name)}</p><p className="truncate text-xs text-[var(--muted)]">/{category.slug} · {category.is_active?"نشط":"متوقف"}</p></div><CategoryActions category={category}/></div><Link href={`/admin/categories/${category.id}`} className="mb-3 inline-flex text-xs font-bold text-[var(--brand-orange)]">عرض المتاجر المرتبطة ({storeCounts.get(category.id) ?? 0})</Link><CategoryEditor category={category}/></article>)}</div>:<p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد أقسام بعد.</p>}</>;
}
