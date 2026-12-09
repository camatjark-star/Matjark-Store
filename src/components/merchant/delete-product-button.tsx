"use client";
import { deleteMerchantProduct } from "@/app/actions";
export function DeleteMerchantProductButton({ productId }: { productId: string }) {
  return <form action={deleteMerchantProduct} onSubmit={(event) => { if (!window.confirm("هل تريد حذف هذا المنتج؟ إذا ارتبط بطلبات سابقة سيُخفى بدلاً من حذفه.")) event.preventDefault(); }}><input type="hidden" name="product_id" value={productId}/><button className="rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700">حذف المنتج</button></form>;
}
