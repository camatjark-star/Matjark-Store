import type { Metadata } from "next";
import { InvoiceDocument } from "@/components/account/invoice-document";

export const metadata: Metadata = { title: "الفاتورة", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoiceDocument id={id} access="customer" />;
}
