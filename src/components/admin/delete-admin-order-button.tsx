"use client";

import { deleteAdminOrder } from "@/app/actions";

export function DeleteAdminOrderButton({
  orderId,
  orderNumber,
}: {
  orderId: string;
  orderNumber: string;
}) {
  return (
    <form
      action={deleteAdminOrder}
      onSubmit={(event) => {
        if (!window.confirm(`حذف الطلب ${orderNumber} نهائياً؟ ستُحذف المدفوعات المعلقة/المرفوضة فقط. إذا كان الطلب مرتبطاً بتحصيل أو سجل مالي أو إيصال فلن يُحذف.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="order_id" value={orderId} />
      <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
        حذف الطلب
      </button>
    </form>
  );
}
