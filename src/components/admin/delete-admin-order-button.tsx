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
        if (!window.confirm(`إزالة الطلب ${orderNumber} من واجهات الإدارة والتاجر والعميل؟ سيبقى سجل التحصيل والدفتر المالي محفوظاً، ويُضاف قيد عكسي لصافي استحقاق التاجر عند وجوده.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="order_id" value={orderId} />
      <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
        إزالة الطلب
      </button>
    </form>
  );
}
