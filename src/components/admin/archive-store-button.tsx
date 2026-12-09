"use client";
import { archiveAdminStore } from "@/app/actions";

export function ArchiveStoreButton({ storeId }: { storeId: string }) {
  return <form action={archiveAdminStore} onSubmit={(event) => { if (!window.confirm("أرشفة المتجر؟ سيختفي عن العملاء مع الاحتفاظ بالطلبات والمدفوعات والفواتير.")) event.preventDefault(); }}>
    <input type="hidden" name="vendor_id" value={storeId}/>
    <button className="rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700">أرشفة المتجر</button>
  </form>;
}
