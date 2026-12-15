"use client";

import { useState } from "react";
import { requestAdminStoreOwnerEmailChange } from "@/app/actions";

export function StoreOwnerLoginEmail({ storeId, currentEmail }: { storeId: string; currentEmail: string }) {
  const [busy, setBusy] = useState(false);

  return <form action={requestAdminStoreOwnerEmailChange} onSubmit={(event) => {
    if (!window.confirm("سيصل للمالك طلب تأكيد على بريده الجديد، ولن يتغير بريد الدخول قبل تأكيده. متابعة؟")) {
      event.preventDefault();
      return;
    }
    setBusy(true);
  }} className="mt-3 grid gap-2 rounded-xl border border-[var(--line)] p-3 sm:grid-cols-[1fr_auto]">
    <input type="hidden" name="vendor_id" value={storeId}/>
    <label className="grid gap-1 text-sm font-bold">تغيير بريد دخول المالك (يتطلب تأكيداً من المالك)
      <input name="new_email" type="email" required maxLength={160} defaultValue={currentEmail}
        className="rounded-lg border border-[var(--line)] px-3 py-2 font-normal"/>
    </label>
    <button disabled={busy} className="self-end rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-bold disabled:opacity-50">
      {busy ? "جارٍ الإرسال..." : "إرسال طلب التأكيد"}
    </button>
  </form>;
}
