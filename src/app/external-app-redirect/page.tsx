import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExternalAppRedirect } from "@/components/storefront/external-app-redirect";
import { appOrigins, appRoutes } from "@/lib/app-origins";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ExternalAppRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  if (params.destination !== "merchant-application") redirect(appRoutes.store);

  const targetUrl = new URL(appRoutes.controlMerchantApplication, appOrigins.control);
  for (const [key, value] of Object.entries(params)) {
    if (key === "destination" || key === "_rsc" || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) targetUrl.searchParams.append(key, item);
  }
  const target = targetUrl.href;
  return <ExternalAppRedirect target={target} />;
}
