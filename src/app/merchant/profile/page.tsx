import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "بيانات المتجر", robots: { index: false, follow: false } };

export default function MerchantProfilePage() {
  redirect("/merchant/store-settings");
}
