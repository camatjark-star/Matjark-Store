"use client";

import { setAdminStoreApproval } from "@/app/actions";

export function StoreApprovalForm({ storeId, status, rejectionReason }: {
  storeId: string;
  status: string;
  rejectionReason: string | null;
}) {
  return <form action={setAdminStoreApproval} onSubmit={(event) => {
    if (!window.confirm("هل تؤكد تغيير حالة اعتماد المتجر؟")) event.preventDefault();
  }} className="mt-4 grid gap-2 rounded-xl bg-[var(--surface)] p-3 sm:flex sm:flex-wrap sm:items-end">
    <input type="hidden" name="vendor_id" value={storeId}/>
    <label className="grid gap-1 text-sm font-bold">حالة الاعتماد
      <select name="status" defaultValue={status} className="rounded-lg border px-3 py-2 text-sm">
        <option value="pending">قيد المراجعة</option>
        <option value="approved">معتمد</option>
        <option value="rejected">مرفوض</option>
      </select>
    </label>
    <label className="grid gap-1 text-sm font-bold sm:min-w-72 sm:flex-1">ملاحظة الرفض
      <input name="rejection_reason" maxLength={500} defaultValue={rejectionReason ?? ""}
        className="rounded-lg border px-3 py-2 text-sm font-normal"/>
    </label>
    <button className="rounded-lg bg-[var(--brand-orange)] px-3 py-2 text-sm font-bold text-white">حفظ الحالة</button>
  </form>;
}
