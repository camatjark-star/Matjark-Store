"use client";

import { deleteAdminStore } from "@/app/actions";

export function DeleteAdminStoreButton({
  storeId,
  storeName,
  returnTo = "/admin/stores",
}: {
  storeId: string;
  storeName: string;
  returnTo?: "/admin/stores" | "/admin/merchants";
}) {
  return (
    <form
      action={deleteAdminStore}
      onSubmit={(event) => {
        if (!window.confirm(`حذف المتجر «${storeName}» نهائياً؟ سيُرفض الحذف إذا كان للمتجر طلبات أو قيود أو ارتباطات تاريخية.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="vendor_id" value={storeId} />
      <input type="hidden" name="return_to" value={returnTo} />
      <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
        حذف المتجر نهائياً
      </button>
    </form>
  );
}
