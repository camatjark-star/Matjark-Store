"use client";

import { deleteMerchantAccount } from "@/app/actions";

export function DeleteMerchantAccountButton({
  profileId,
  name,
}: {
  profileId: string;
  name: string;
}) {
  return (
    <form
      action={deleteMerchantAccount}
      onSubmit={(event) => {
        if (!window.confirm(`حذف حساب التاجر «${name}» نهائياً؟ لا يمكن الحذف إذا كان للحساب متجر أو طلب أو سجل مالي/تشغيلي مرتبط.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="profile_id" value={profileId} />
      <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
        حذف حساب التاجر
      </button>
    </form>
  );
}
