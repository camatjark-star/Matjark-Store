"use client";
import { deleteAdminProduct } from "@/app/actions";
export function DeleteAdminProductButton({ productId }: { productId: string }) {
  return <form action={deleteAdminProduct} onSubmit={(event) => { if (!window.confirm("إزالة المنتج من التطبيق؟ سيُحذف إذا لم يرتبط بسجل، وإلا سيختفي من جميع القوائم مع الاحتفاظ بسجل الطلبات والكوبونات.")) event.preventDefault(); }}><input type="hidden" name="product_id" value={productId}/><button className="rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700">حذف المنتج</button></form>;
}
