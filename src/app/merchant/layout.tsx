import { requireMerchant } from "@/lib/auth";
import { DashboardSidebar } from "@/components/admin/dashboard-sidebar";
import { BrandLogo } from "@/components/brand/logo";
import { NotificationBell } from "@/components/storefront/notification-bell";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { getThemePreference } from "@/lib/theme";
import { getPublicPlatformSettings } from "@/lib/seo";
export const metadata = { title: { template: "%s | لوحة التاجر", default: "لوحة التاجر" }, robots: { index: false, follow: false } };
export default async function MerchantLayout({ children }: { children: React.ReactNode }) { const [{ user, vendor }, theme, platform] = await Promise.all([requireMerchant(), getThemePreference(), getPublicPlatformSettings()]); return <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8"><div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#eef5df] p-4"><div className="flex items-center gap-4"><BrandLogo compact src={platform.logo_url} alt={platform.app_name}/><div><p className="text-xs font-bold text-[#64852e]">لوحة التاجر</p><p className="mt-1 text-lg font-black">{vendor.business_name}</p></div></div><div className="flex items-center gap-2"><AppearanceControl initialTheme={theme} compact/><NotificationBell userId={user.id}/></div></div><div className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6"><DashboardSidebar kind="merchant" initialTheme={theme} appName={platform.app_name}/><div className="min-w-0">{children}</div></div></div>; }

