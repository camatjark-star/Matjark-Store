import type { Banner } from "@/lib/marketplace";
import { requireAdminPermission } from "@/lib/auth";
import { BannerForm } from "@/components/admin/banner-form";
import { BannerManagementList } from "@/components/admin/banner-management-list";

export const dynamic = "force-dynamic";

export default async function AdminBannersPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string; saved?: string; ordered?: string; deleted?: string }> }) {
  const { db } = await requireAdminPermission("marketing.manage");
  const [{ data, error }, params] = await Promise.all([
    db.from("banners").select("id,title,image_desktop,image_mobile,target_url,display_duration_seconds,sort_order,is_active,starts_at,ends_at").order("sort_order").order("id").limit(100),
    searchParams,
  ]);
  const errorMessage = params.error === "invalid"
    ? "تحقق من عنوان البنر والصور والرابط والتواريخ ومدة العرض."
    : params.error === "order"
      ? "تعذر حفظ ترتيب البنرات. حدّث الصفحة وحاول مرة أخرى."
      : params.error === "save" || params.error === "action"
        ? "تعذر حفظ التغييرات. حاول مرة أخرى."
        : error
          ? "تعذر تحميل البنرات. تحقق من اتصال قاعدة البيانات وتطبيق ترحيل البنرات."
          : null;
  const successMessage = params.created
    ? "تم رفع البنر ونشره."
    : params.saved
      ? "تم حفظ تغييرات البنر."
      : params.ordered
        ? "تم حفظ ترتيب البنرات."
        : params.deleted
          ? "تم حذف البنر."
          : null;
  return <>
    <h1 className="text-2xl font-black">إدارة البنرات</h1>
    <BannerForm/>
    {errorMessage ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p> : null}
    {successMessage ? <p role="status" className="mt-4 rounded-xl bg-[var(--accent-soft)] p-3 text-sm text-[var(--accent-ink)]">{successMessage}</p> : null}
    {!error && data?.length ? <BannerManagementList banners={data as unknown as (Banner & { sort_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null })[]}/> : !error ? <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد بنرات حالياً.</p> : null}
  </>;
}
