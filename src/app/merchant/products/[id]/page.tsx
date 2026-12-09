import { redirect } from "next/navigation";
export default async function MerchantProductDetailsRedirect({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; redirect(`/merchant/products/${encodeURIComponent(id)}/edit`); }
