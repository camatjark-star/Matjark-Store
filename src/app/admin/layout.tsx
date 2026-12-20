import { getMyStaffPermissions, requireAdmin } from "@/lib/auth";
import { DashboardSidebar } from "@/components/admin/dashboard-sidebar";
import { NotificationBell } from "@/components/storefront/notification-bell";
import { AppearanceControl } from "@/components/theme/appearance-control";
import { getThemePreference } from "@/lib/theme";
import { getPublicPlatformSettings } from "@/lib/seo";
import { BrandLogo } from "@/components/brand/logo";
export const metadata={title:{template:"%s | إدارة متجرك",default:"إدارة متجرك"},robots:{index:false,follow:false}};
export default async function AdminLayout({children}:{children:React.ReactNode}){const[{db,profile,user},theme,platform]=await Promise.all([requireAdmin(),getThemePreference(),getPublicPlatformSettings()]);const permissions=await getMyStaffPermissions(db);return <div className="mx-auto max-w-7xl px-3 pb-24 pt-3 sm:px-4 sm:pt-6 lg:px-8 lg:pb-6"><div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-[#282a2d] p-3 text-white sm:mb-5 sm:gap-3 sm:p-4"><div className="flex min-w-0 items-center gap-3 sm:gap-4"><BrandLogo compact src={platform.logo_url} alt={platform.app_name}/><div className="min-w-0"><p className="text-[11px] text-white/70 sm:text-xs">لوحة الإدارة المركزية</p><p className="truncate text-sm font-extrabold sm:text-base">{profile.full_name||`إدارة ${platform.app_name}`}</p></div></div><div className="flex shrink-0 items-center gap-1 sm:gap-2"><AppearanceControl initialTheme={theme} compact/><NotificationBell userId={user.id}/><span className="hidden rounded-full bg-white/10 px-3 py-1 text-xs sm:inline">{profile.role==="super_admin"?"مالك التطبيق":"مدير"}</span></div></div><div className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6"><DashboardSidebar kind="admin" permissions={permissions} isOwner={profile.role==="super_admin"} initialTheme={theme} appName={platform.app_name}/><main className="min-w-0">{children}</main></div></div>;}

