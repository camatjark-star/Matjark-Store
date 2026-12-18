"use client";
import { deleteAdminProduct } from "@/app/actions";
import { Trash2 } from "lucide-react";
import { useTransition } from "react";
export function DeleteAdminProductButton({ productId }: { productId: string }) {
  const [pending, startTransition] = useTransition();
  return <form action={(form) => startTransition(() => void deleteAdminProduct(form))} onSubmit={(event) => { if (pending || !window.confirm("إزالة المنتج من التطبيق؟ سيُحذف إذا لم يرتبط بسجل، وإلا سيختفي من جميع القوائم مع الاحتفاظ بسجل الطلبات والكوبونات.")) event.preventDefault(); }}><input type="hidden" name="product_id" value={productId}/><button type="submit" disabled={pending} aria-label="حذف المنتج" title="حذف المنتج" className="grid h-11 w-11 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:cursor-wait disabled:opacity-60"><Trash2 size={18} strokeWidth={2}/></button></form>;
}
