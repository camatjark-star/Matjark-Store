"use client";
import { usePathname } from "next/navigation";
import { AppInstallPrompt } from "@/components/pwa/app-install-prompt";
import { PullToRefresh } from "@/components/pwa/pull-to-refresh";

export function StorefrontFrame({ header, footer, children }: { header: React.ReactNode; footer: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") return <><PullToRefresh /><AppInstallPrompt />{children}{footer}</>;

  const embeddedInvoice = pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");
  return <><PullToRefresh /><AppInstallPrompt />{embeddedInvoice ? null : header}<main className={embeddedInvoice ? "min-h-screen" : "content-bottom min-h-[60vh]"}>{children}</main>{embeddedInvoice ? null : footer}</>;
}
