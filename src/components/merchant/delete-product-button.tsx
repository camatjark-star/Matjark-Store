"use client";
import { deleteMerchantProduct } from "@/app/actions";
import { Trash2 } from "lucide-react";
import { useTransition } from "react";
export function DeleteMerchantProductButton({ productId, productName = "المنتج" }: { productId: string; productName?: string }) {
  const [pending, startTransition] = useTransition();
  return <form action={(form) => startTransition(() => void deleteMerchantProduct(form))} onSubmit={(event) => { if (pending || !window.confirm(`هل تريد حذف ${productName}؟ إذا ارتبط بطلبات سابقة سيُخفى بدلاً من حذفه.`)) event.preventDefault(); }}><input type="hidden" name="product_id" value={productId}/><button type="submit" disabled={pending} aria-label={`حذف ${productName}`} title={`حذف ${productName}`} className="grid h-11 w-11 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-700 transition hover:border-red-300 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-wait disabled:opacity-60"><Trash2 size={18} strokeWidth={2}/></button></form>;
}
