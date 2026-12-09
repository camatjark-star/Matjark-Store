import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMerchant } from "@/lib/auth";
import { InvoiceDocument } from "@/components/account/invoice-document";

export const metadata: Metadata = { title: "معاينة الفاتورة", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MerchantInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { db, vendor }] = await Promise.all([params, requireMerchant("/merchant/orders")]);
  const { data: order } = await db.from("orders").select("id").eq("id", id).eq("vendor_id", vendor.id).maybeSingle();
  if (!order) notFound();
  return <InvoiceDocument id={id} preview access="merchant" />;
}
