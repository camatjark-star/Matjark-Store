"use client";
import { usePathname } from "next/navigation";
import { AppInstallPrompt } from "@/components/pwa/app-install-prompt";
import { PullToRefresh } from "@/components/pwa/pull-to-refresh";

export function StorefrontFrame({ header, footer, children }: { header: React.ReactNode; footer: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") return <><PullToRefresh /><AppInstallPrompt />{children}</>;

  const dashboard = pathname.startsWith("/admin") || pathname.startsWith("/merchant");
  const embeddedInvoice = /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname) || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");
  const bare = dashboard || embeddedInvoice;
  const mainClass = dashboard ? "min-h-[70vh]" : embeddedInvoice ? "min-h-screen" : "content-bottom min-h-[60vh]";

  return <><PullToRefresh /><AppInstallPrompt />{bare ? null : header}<main className={mainClass}>{children}</main>{bare ? null : footer}</>;
}
