import type { Banner } from "@/lib/marketplace";
import { requireAdminPermission } from "@/lib/auth";
import { BannerForm } from "@/components/admin/banner-form";
import { BannerManagementList } from "@/components/admin/banner-management-list";

export const dynamic = "force-dynamic";

export default async function AdminBannersPage() {
  const { db } = await requireAdminPermission("marketing.manage");
  const { data, error } = await db.from("banners").select("id,title,image_desktop,image_mobile,target_url,display_duration_seconds,sort_order,is_active,starts_at,ends_at").order("sort_order").limit(100);
  return <>
    <h1 className="text-2xl font-black">إدارة البنرات</h1>
    <BannerForm/>
    {error ? <p role="status" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل البنرات. طبّق ترحيل 0070 ثم أعد المحاولة.</p> : data?.length ? <BannerManagementList banners={data as unknown as (Banner & { sort_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null })[]}/> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد بنرات حالياً.</p>}
  </>;
}
