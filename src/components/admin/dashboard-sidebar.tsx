"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Boxes, ClipboardList, LayoutDashboard, ListTree, Menu, Package, Settings, Shield, Store, Users, UserRound, ChartNoAxesCombined, WalletCards, ArrowLeftRight, X, Tag, FileSpreadsheet, type LucideIcon } from "lucide-react";
import { Printer } from "lucide-react";
import { AppearanceControl } from "@/components/theme/appearance-control";
import type { ThemePreference } from "@/lib/theme";
import { t } from "@/i18n";

const adminItems: { label: string; href: string; Icon: LucideIcon; permission?: string; ownerOnly?: boolean }[] = [
  { label: "نظرة عامة", href: "/admin", Icon: LayoutDashboard, permission: "dashboard.view" },
  { label: "طلبات التجار", href: "/admin/merchant-requests", Icon: ClipboardList, ownerOnly: true },
  { label: "التجار", href: "/admin/merchants", Icon: Store, permission: "stores.manage" },
  { label: "المتاجر", href: "/admin/stores", Icon: Store, permission: "stores.manage" },
  { label: "المنتجات", href: "/admin/products", Icon: Package, permission: "catalog.manage" },
  { label: "استيراد وتصدير المنتجات", href: "/admin/products/import-export", Icon: FileSpreadsheet, permission: "catalog.manage" },
  { label: "سوق المستعمل", href: "/admin/used-market", Icon: Tag, permission: "used_listings.manage" },
  { label: "الأقسام", href: "/admin/categories", Icon: ListTree, permission: "catalog.manage" },
  { label: "الطلبات", href: "/admin/orders", Icon: Boxes, permission: "orders.manage" },
  { label: "العملاء", href: "/admin/customers", Icon: Users, permission: "customers.manage" },
  { label: "الموظفون", href: "/admin/employees", Icon: UserRound, ownerOnly: true },
  { label: "الأدوار والصلاحيات", href: "/admin/roles", Icon: Shield, ownerOnly: true },
  { label: "التقارير", href: "/admin/reports", Icon: ChartNoAxesCombined, permission: "reports.view" },
  { label: "المدفوعات", href: "/admin/payments", Icon: ClipboardList, permission: "payments.manage" },
  { label: "العمولات", href: "/admin/commissions", Icon: ChartNoAxesCombined, permission: "commissions.manage" },
  { label: "الحسابات المالية للمتاجر", href: "/admin/finances", Icon: WalletCards, permission: "settlements.manage" },
  { label: "التسويات المالية", href: "/admin/settlements", Icon: WalletCards, permission: "settlements.manage" },
  { label: "الدعم والشكاوى", href: "/admin/support", Icon: Activity, permission: "support.manage" },
  { label: "البنرات", href: "/admin/banners", Icon: LayoutDashboard, permission: "marketing.manage" },
  { label: "أكواد الخصم", href: "/admin/coupons", Icon: Package, permission: "marketing.manage" },
  { label: "المخزون", href: "/admin/inventory", Icon: Boxes, permission: "inventory.manage" },
  { label: "مناطق التوصيل", href: "/admin/shipping", Icon: Store, permission: "shipping.manage" },
  { label: "إدارة السائقين", href: "/admin/drivers", Icon: Users, permission: "drivers.manage" },
  { label: "الإشعارات", href: "/admin/notifications", Icon: Activity, permission: "notifications.manage" },
  { label: "الإعدادات", href: "/admin/settings", Icon: Settings, permission: "system.manage" },
  { label: "سجل النشاط", href: "/admin/activity-logs", Icon: Activity, permission: "activity.read" },
];


const merchantItems: { label: string; href: string; Icon: LucideIcon }[] = [
  { label: "نظرة عامة", href: "/merchant", Icon: LayoutDashboard },
  { label: "المنتجات", href: "/merchant/products", Icon: Package },
  { label: "التصنيفات", href: "/merchant/categories", Icon: ListTree },
  { label: "الطلبات", href: "/merchant/orders", Icon: ClipboardList },
  { label: "الإشعارات", href: "/merchant/notifications", Icon: Activity },
  { label: "الدعم", href: "/account/support", Icon: Activity },
  { label: "المبيعات", href: "/merchant/sales", Icon: ChartNoAxesCombined },
  { label: "الحسابات والمستحقات", href: "/merchant/finances", Icon: WalletCards },
  { label: "المعاملات المالية", href: "/merchant/transactions", Icon: ArrowLeftRight },
  { label: "المخزون", href: "/merchant/inventory", Icon: Boxes },
  { label: "العملاء", href: "/merchant/customers", Icon: Users },
  { label: "التقارير", href: "/merchant/reports", Icon: Activity },
  { label: "إعدادات المتجر", href: "/merchant/store-settings", Icon: Settings },
  { label: t("printer.title"), href: "/merchant/settings/printers", Icon: Printer },
  { label: "السائقون", href: "/merchant/drivers", Icon: Users },
];

export function DashboardSidebar({ kind, permissions = ["*"], isOwner = false, initialTheme = "system", appName = "متجرك", merchantDriverManagement = false }: { kind: "admin" | "merchant"; permissions?: string[]; isOwner?: boolean; initialTheme?: ThemePreference; appName?: string; merchantDriverManagement?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [openedOnPath, setOpenedOnPath] = useState(pathname);
  const drawerOpen = open && openedOnPath === pathname;
  const items = kind === "admin"
    ? adminItems.filter((item) => item.ownerOnly ? isOwner : item.permission === "drivers.manage" ? isOwner || permissions.includes("drivers.manage") : !item.permission || permissions.includes("*") || permissions.includes(item.permission))
    : merchantItems.filter((item) => item.href !== "/merchant/drivers" || merchantDriverManagement);
  const title = kind === "admin" ? "قائمة الإدارة" : "قائمة التاجر";

  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [drawerOpen]);

  const nav = (
    <nav aria-label={title} className="grid gap-1">
      {items.length ? items.map(({ label, href, Icon }) => {
        const matchesPath = href === (kind === "admin" ? "/admin" : "/merchant")
          ? pathname === href
          : pathname === href || pathname.startsWith(`${href}/`);
        const active = matchesPath && !(kind === "admin" && href === "/admin/products" && pathname.startsWith("/admin/products/import-export"));
        return (
          <Link key={href} href={href} prefetch={false} onMouseEnter={() => router.prefetch(href)} onFocus={() => router.prefetch(href)} onTouchStart={() => router.prefetch(href)} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors ${active ? "bg-orange-50 text-[var(--brand-orange)]" : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"}`}>
            <Icon size={18} /><span>{label}</span>
            {active ? <span className="mr-auto h-2 w-2 rounded-full bg-[var(--brand-orange)]" /> : null}
          </Link>
        );
      }) : <p className="rounded-xl bg-[var(--surface)] p-3 text-xs leading-5 text-[var(--muted)]">لا توجد صلاحيات إدارية مسندة لهذا الحساب. تواصل مع مالك التطبيق.</p>}
      <div className="mt-2 border-t border-[var(--line)] pt-2">
        <Link href="/store" onClick={() => setOpen(false)}
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]">
          <Store size={18} /><span>العودة إلى المتجر</span>
        </Link>
      </div>
    </nav>
  );

  return <div className="min-w-0">
    <aside className="sticky top-24 hidden h-fit max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-2 shadow-sm lg:block">
      <p className="px-3 pb-2 pt-2 text-xs font-extrabold text-[var(--muted)]">{title}</p>{nav}
    </aside>
    {drawerOpen ? <div className="fixed inset-0 z-[100]">
      <button type="button" aria-label="إغلاق القائمة" onClick={() => setOpen(false)} className="absolute inset-0 h-full w-full bg-black/50" />
      <aside id="dashboard-navigation-drawer" dir="rtl" role="dialog" aria-modal="true" aria-label={title}
        className="absolute bottom-0 right-0 top-0 flex h-[100dvh] max-h-[100dvh] w-[min(21rem,88vw)] flex-col overflow-hidden border-l border-[var(--line)] bg-white p-4 text-[var(--ink)] shadow-2xl">
        <div className="mb-3 flex shrink-0 items-center justify-between border-b border-[var(--line)] pb-4">
          <div><p className="text-lg font-black">{appName}</p><p className="mt-0.5 text-xs font-bold text-[var(--muted)]">{title}</p></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[var(--surface)]"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y">{nav}<div className="mt-4 border-t border-[var(--line)] pt-4"><AppearanceControl initialTheme={initialTheme} /></div></div>
      </aside>
    </div> : null}
    <nav aria-label={`تنقل سريع - ${title}`} className="dashboard-mobile-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--line)] bg-[var(--surface-raised)]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_26px_rgba(25,31,38,.12)] backdrop-blur-xl lg:hidden">
      {[
        { label: "الرئيسية", href: kind === "admin" ? "/admin" : "/merchant", Icon: LayoutDashboard },
        { label: "المنتجات", href: kind === "admin" ? "/admin/products" : "/merchant/products", Icon: Package },
        { label: "الطلبات", href: kind === "admin" ? "/admin/orders" : "/merchant/orders", Icon: Boxes },
      ].map(({ label, href, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        const selected = active && !(kind === "admin" && href === "/admin/products" && pathname.startsWith("/admin/products/import-export"));
        return <Link key={href} href={href} aria-current={selected ? "page" : undefined} className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-orange)] ${selected ? "text-[var(--brand-orange)]" : "text-[var(--muted)]"}`}>
          <Icon size={21} strokeWidth={selected ? 2.5 : 1.9} /><span>{label}</span>
        </Link>;
      })}
      <button type="button" aria-expanded={drawerOpen} aria-controls={drawerOpen ? "dashboard-navigation-drawer" : undefined} onClick={() => { setOpenedOnPath(pathname); setOpen(true); }} className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold text-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-orange)]">
        <Menu size={21} /><span>المزيد</span>
      </button>
    </nav>
  </div>;
}
