import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { getAdminProducts } from "@/lib/admin-products";
import { normalizeAdminProductFilters } from "@/lib/admin-product-filters";
import { AdminProductsList } from "@/components/admin/admin-products-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المنتجات", robots: { index: false, follow: false } };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; state?: string; page?: string; deleted?: string; archived?: string; already_deleted?: string; bulk_deleted?: string; bulk_archived?: string; bulk_already_deleted?: string; bulk_missing?: string; error?: string }> }) {
  const { db, profile } = await requireAdminPermission("catalog.manage");
  const params = await searchParams;
  const filters = normalizeAdminProductFilters(params.q, params.state, params.page);
  const { rows, error, count } = await getAdminProducts(db, filters);

  return <>
    <div><h1 className="text-2xl font-black">المنتجات</h1><p className="mt-1 text-sm text-[var(--muted)]">مراجعة وإدارة المنتجات المنشورة في المتاجر.</p></div>
    <div className="mt-4 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:flex"><Link href="/admin/products/new" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white">إضافة منتج</Link><Link href="/admin/products/import-export" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] px-4 text-center text-sm font-bold">استيراد وتصدير المنتجات</Link></div>
    {params.deleted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم حذف المنتج.</p> : null}
    {params.archived ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُزيل المنتج المرتبط بطلبات أو كوبونات من جميع القوائم، مع الاحتفاظ بسجله لحماية البيانات التاريخية.</p> : null}
    {params.already_deleted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">المنتج مُزال بالفعل؛ لم تُكرر العملية.</p> : null}
    {params.bulk_deleted !== undefined || params.bulk_archived !== undefined ? (
      <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">
        اكتملت العملية: حُذف نهائياً {Number(params.bulk_deleted || 0)} منتج غير مرتبط، وأُزيل {Number(params.bulk_archived || 0)} منتج مرتبط من جميع القوائم مع حفظ سجله التاريخي{Number(params.bulk_already_deleted || 0) ? `، وكان ${Number(params.bulk_already_deleted)} مُزالاً مسبقاً` : ""}{Number(params.bulk_missing || 0) ? `، ولم يُعثر على ${Number(params.bulk_missing)} منتج` : ""}.
      </p>
    ) : null}
    {params.error === "delete" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حذف المنتج.</p> : null}
    <AdminProductsList
      initialRows={rows}
      initialCount={count}
      initialError={Boolean(error)}
      initialQuery={filters.q}
      initialState={filters.state}
      initialPage={filters.page}
      isSuperAdmin={profile.role === "super_admin"}
    />
  </>;
}
