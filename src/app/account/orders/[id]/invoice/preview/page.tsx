import type { Metadata } from "next";
import { InvoiceDocument } from "@/components/account/invoice-document";

export const metadata: Metadata = { title: "معاينة الفاتورة", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function InvoicePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoiceDocument id={id} preview access="merchant" />;
}
