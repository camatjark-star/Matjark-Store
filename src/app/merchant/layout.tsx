import { requireMerchant } from "@/lib/auth";
import { DashboardSidebar } from "@/components/admin/dashboard-sidebar";
import { BrandLogo } from "@/components/brand/logo";
import { NotificationBell } from "@/components/storefront/notification-bell";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { getThemePreference } from "@/lib/theme";
import { getPublicPlatformSettings } from "@/lib/seo";
import { logServerPerformance, monotonicNow } from "@/lib/performance-diagnostics";
import { getMerchantDriverAssignmentSetting } from "@/lib/driver-management";

export const metadata = { title: { template: "%s | لوحة التاجر", default: "لوحة التاجر" }, robots: { index: false, follow: false } };

export default async function MerchantLayout({ children }: { children: React.ReactNode }) {
  const requestId = crypto.randomUUID();
  const layoutStartedAt = monotonicNow();
  const stageDurations: Record<string, number> = {};
  const timed = async <T,>(stage: string, operation: () => Promise<T>) => {
    const startedAt = monotonicNow();
    try {
      return await operation();
    } finally {
      stageDurations[stage] = Number((monotonicNow() - startedAt).toFixed(1));
    }
  };

  const [{ db, user, vendor }, theme, platform] = await Promise.all([
    timed("merchantContext", () => requireMerchant()),
    timed("themeCookie", () => getThemePreference()),
    timed("publicPlatformSettings", () => getPublicPlatformSettings()),
  ]);
  const driverSetting = await timed("merchantDriverSetting", () => getMerchantDriverAssignmentSetting(db));
  if (driverSetting.errorCode) console.error("Merchant driver setting read failed", { code: driverSetting.errorCode });
  const merchantDriverManagement = driverSetting.enabled;
  logServerPerformance("matjark_merchant_layout", {
    requestId,
    pathname: "/merchant/*",
    stageName: "layout-data",
    stageDurations,
    layoutDataWallMs: Number((monotonicNow() - layoutStartedAt).toFixed(1)),
  });

  return <div className="mx-auto max-w-7xl px-3 pb-24 pt-3 sm:px-4 sm:pt-6 lg:px-8 lg:pb-6">
    <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-[#eef5df] p-3 sm:mb-5 sm:gap-4 sm:p-4">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <BrandLogo compact src={platform.logo_url} alt={platform.app_name}/>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#64852e] sm:text-xs">لوحة التاجر</p>
          <p className="mt-0.5 truncate text-sm font-black sm:mt-1 sm:text-lg">{vendor.business_name}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <AppearanceControl initialTheme={theme} compact/>
        <NotificationBell userId={user.id}/>
      </div>
    </div>
    <div className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6">
      <DashboardSidebar kind="merchant" initialTheme={theme} appName={platform.app_name} merchantDriverManagement={merchantDriverManagement}/>
      <main className="min-w-0">{children}</main>
    </div>
  </div>;
}
