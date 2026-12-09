import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { InvoiceDocument } from "@/components/account/invoice-document";

export const metadata: Metadata = { title: "معاينة الفاتورة", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { db }] = await Promise.all([params, requireAdminPermission("orders.manage")]);
  const { data: order } = await db.from("orders").select("id").eq("id", id).maybeSingle();
  if (!order) notFound();
  return <InvoiceDocument id={id} preview access="admin" />;
}
