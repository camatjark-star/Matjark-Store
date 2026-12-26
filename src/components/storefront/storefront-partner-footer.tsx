"use client";

import Link from "next/link";
import { useStorefrontSession } from "./storefront-session";
import { t } from "@/i18n";
import { appOrigins } from "@/lib/app-origins";

export function StorefrontPartnerFooter({ title }: { title: string }) {
  const { loaded, isVendor, isDriver } = useStorefrontSession();
  const partnerLinks: [string, string][] = loaded
    ? [[isVendor ? "لوحة التاجر" : "انضم كتاجر", isVendor ? `${appOrigins.control}/merchant` : `${appOrigins.control}/become-merchant`], [isDriver ? "بوابة السائق" : "التقديم كسائق", isDriver ? `${appOrigins.driver}/driver` : `${appOrigins.driver}/driver/register`], ["تصفح الأقسام", "/categories"], [t("navigation.usedMarket"), "/used-market"]]
    : [["التقديم كسائق", `${appOrigins.driver}/driver/register`], ["تصفح الأقسام", "/categories"], [t("navigation.usedMarket"), "/used-market"]];

  return <div><h2 className="font-bold">{title}</h2><nav className="mt-3 grid gap-2 text-sm text-[var(--muted)]">{partnerLinks.map(([label, href]) => href.startsWith("http") ? <a key={href} href={href} className="hover:text-[var(--brand-orange)]">{label}</a> : <Link key={href} href={href} className="hover:text-[var(--brand-orange)]">{label}</Link>)}</nav></div>;
}
