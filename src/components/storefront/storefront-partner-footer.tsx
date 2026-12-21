"use client";

import Link from "next/link";
import { useStorefrontSession } from "./storefront-session";
import { t } from "@/i18n";

export function StorefrontPartnerFooter({ title }: { title: string }) {
  const { loaded, isVendor } = useStorefrontSession();
  const partnerLinks: [string, string][] = loaded
    ? [[isVendor ? "لوحة التاجر" : "انضم كتاجر", isVendor ? "/merchant" : "/become-merchant"], ["التقديم كسائق", "/driver/register"], ["تصفح الأقسام", "/categories"], [t("navigation.usedMarket"), "/used-market"]]
    : [["التقديم كسائق", "/driver/register"], ["تصفح الأقسام", "/categories"], [t("navigation.usedMarket"), "/used-market"]];

  return <div><h2 className="font-bold">{title}</h2><nav className="mt-3 grid gap-2 text-sm text-[var(--muted)]">{partnerLinks.map(([label, href]) => <Link key={href} href={href} className="hover:text-[var(--brand-orange)]">{label}</Link>)}</nav></div>;
}
